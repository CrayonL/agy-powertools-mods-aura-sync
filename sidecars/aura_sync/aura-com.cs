// ASUS Aura SDK (AuraSdk_x64.dll) 通用 64 位 COM 接口与设备控制器
// 兼容 IAuraSdk2（覆盖新旧版 Armoury Crate / LightingService）及全系华硕 Aura 设备

using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

namespace AgyAuraSync
{
    [ComImport, Guid("9af6260e-4311-417d-b3ef-b85a34cf3244"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    internal interface IAuraRgbLight
    {
        byte Red { get; set; }
        byte Green { get; set; }
        byte Blue { get; set; }
        string Name { [return: MarshalAs(UnmanagedType.BStr)] get; }
        // ASUS Aura SDK 字节序为 0x00BBGGRR
        uint Color { get; set; }
    }

    [ComImport, Guid("003065bc-b562-454e-adcb-a9b70042d486"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    internal interface IAuraRgbLightCollection
    {
        [return: MarshalAs(UnmanagedType.IUnknown)]
        object _NewEnum();
        int Count { get; }
        IAuraRgbLight this[int index] { get; }
    }

    [ComImport, Guid("6a30d789-f5da-4f26-bf09-6dfb9dedf91e"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    internal interface IAuraSyncDevice
    {
        IAuraRgbLightCollection Lights { get; }
        uint Type { get; }
        string Name { [return: MarshalAs(UnmanagedType.BStr)] get; }
        uint Width { get; }
        uint Height { get; }
        void Apply();
    }

    [ComImport, Guid("87fc56ab-99ca-4fd3-b561-2eedd719da57"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    internal interface IAuraSyncDeviceCollection
    {
        [return: MarshalAs(UnmanagedType.IUnknown)]
        object _NewEnum();
        int Count { get; }
        IAuraSyncDevice this[int index] { get; }
    }

    // 使用 IAuraSdk2 作为基线接口（兼容旧版 SDK），若支持 IAuraSdk3 则用于核验是否真正拿到控制权
    [ComImport, Guid("ee69dbae-33ff-4e45-b378-01797a59852d"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    internal interface IAuraSdk2
    {
        IAuraSyncDeviceCollection Enumerate(uint devType);
        void SwitchMode();
        void ReleaseControl(uint reserved);
    }

    [ComImport, Guid("b9a57a8a-7caf-46d8-960b-2328330fe8c6"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    internal interface IAuraSdk3
    {
        IAuraSyncDeviceCollection Enumerate(uint devType);
        void SwitchMode();
        void ReleaseControl(uint reserved);
        void RequireTokenByType(object token, int devType);
        int RequireDeviceControlState(uint devType);
    }

    internal sealed class CachedDevice
    {
        public string Name;
        public uint Type;
        public int Width;
        public int Height;
        public bool IsSingleZone;
        public bool IsLinearStrip;
        public IAuraSyncDevice Device;
        public IAuraRgbLight[] Lights;
        public float[] NormX;
        public float[] NormY;
        public float[] PerimParam;
        public float[] EdgeDist;
    }

    internal sealed class AuraController : IDisposable
    {
        private const uint DEVICE_TYPE_WALLPAPER = 0x15000;
        private const uint DEVICE_TYPE_MATRIX = 0xF8900;
        private const uint DEVICE_TYPE_CATEGORY_MASK = 0xF0000;
        private const uint DEVICE_CATEGORY_KEYBOARD = 0x80000;

        private IAuraSdk2 _sdk;
        private IAuraSdk3 _sdk3;
        private readonly List<CachedDevice> _devices = new List<CachedDevice>();
        private string _activeFilter = "";
        private bool _hasControl;
        private long _lastAcquireAttemptMs = -10000;
        private long _lastVerifyMs;
        private const long ACQUIRE_RETRY_MS = 3000;
        private const long VERIFY_CONTROL_MS = 1000;

        public bool HasControl { get { return _hasControl; } }
        public int DeviceCount { get { return _devices.Count; } }

        public void Initialize()
        {
            Type sdkType = Type.GetTypeFromProgID("aura.sdk", throwOnError: true);
            object instance = Activator.CreateInstance(sdkType);
            _sdk = (IAuraSdk2)instance;
            _sdk3 = instance as IAuraSdk3;
        }

        public void PrintProbe(string deviceFilter)
        {
            IAuraSyncDeviceCollection col = _sdk.Enumerate(0);
            Console.WriteLine("AURA_PROBE_START count=" + col.Count);
            for (int i = 0; i < col.Count; i++)
            {
                IAuraSyncDevice dev = col[i];
                bool selected = ShouldIncludeDevice(dev.Name, dev.Type, deviceFilter);
                Console.WriteLine(string.Format(
                    "DEVICE name={0} type=0x{1:X} category={2} width={3} height={4} lights={5} selected={6}",
                    Sanitize(dev.Name), dev.Type, DescribeCategory(dev.Name, dev.Type),
                    dev.Width, dev.Height, dev.Lights.Count, selected ? "true" : "false"));
            }
            Console.WriteLine("AURA_PROBE_END");
        }

        public bool EnsureControl(string deviceFilter, long nowMs)
        {
            if (_hasControl && _sdk3 != null && nowMs - _lastVerifyMs >= VERIFY_CONTROL_MS)
            {
                _lastVerifyMs = nowMs;
                if (_sdk3.RequireDeviceControlState(0) == 0)
                {
                    // 奥创或其他应用已收回控制权，重置状态以便重新申请
                    _hasControl = false;
                    _devices.Clear();
                    _activeFilter = "";
                    Console.WriteLine("STATUS control=revoked");
                }
            }
            if (_hasControl && string.Equals(_activeFilter, deviceFilter, StringComparison.OrdinalIgnoreCase))
                return true;
            if (_hasControl) ReleaseControl();
            if (nowMs - _lastAcquireAttemptMs < ACQUIRE_RETRY_MS) return false;

            _lastAcquireAttemptMs = nowMs;
            _sdk.SwitchMode();
            if (_sdk3 != null && _sdk3.RequireDeviceControlState(0) == 0)
            {
                Console.WriteLine("STATUS control=denied reason=game-lighting-off");
                return false;
            }
            _hasControl = true;
            _lastVerifyMs = nowMs;
            RefreshDevices(deviceFilter);
            Console.WriteLine("STATUS control=acquired devices=" + _devices.Count);
            return true;
        }

        public void ReleaseControl()
        {
            if (!_hasControl || _sdk == null) return;
            try { _sdk.ReleaseControl(0); } catch { }
            _hasControl = false;
            _devices.Clear();
            _activeFilter = "";
            Console.WriteLine("STATUS control=released");
        }

        private void RefreshDevices(string deviceFilter)
        {
            _devices.Clear();
            _activeFilter = deviceFilter;
            IAuraSyncDeviceCollection col = _sdk.Enumerate(0);
            for (int i = 0; i < col.Count; i++)
            {
                IAuraSyncDevice dev = col[i];
                if (!ShouldIncludeDevice(dev.Name, dev.Type, deviceFilter)) continue;
                CachedDevice cached = BuildCachedDevice(dev);
                if (cached != null) _devices.Add(cached);
            }
        }

        private static CachedDevice BuildCachedDevice(IAuraSyncDevice dev)
        {
            IAuraRgbLightCollection lightsCol = dev.Lights;
            int count = lightsCol.Count;
            if (count <= 0) return null;

            var lights = new IAuraRgbLight[count];
            for (int j = 0; j < count; j++) lights[j] = lightsCol[j];

            int w = (int)Math.Max(1, dev.Width);
            int h = (int)Math.Max(1, dev.Height);
            var cached = new CachedDevice
            {
                Name = dev.Name,
                Type = dev.Type,
                Width = w,
                Height = h,
                IsSingleZone = count == 1,
                IsLinearStrip = count > 1 && (w <= 1 || h <= 1 || count <= 6),
                Device = dev,
                Lights = lights,
            };
            BeamRenderer.PrecomputeGeometry(cached);
            return cached;
        }

        public static bool ShouldIncludeDevice(string name, uint type, string filter)
        {
            if (type == DEVICE_TYPE_WALLPAPER || string.Equals(name, "WallPaper", StringComparison.OrdinalIgnoreCase))
                return false;
            if (string.Equals(filter, "keyboard", StringComparison.OrdinalIgnoreCase))
                return (type & DEVICE_TYPE_CATEGORY_MASK) == DEVICE_CATEGORY_KEYBOARD;
            if (string.Equals(filter, "peripherals", StringComparison.OrdinalIgnoreCase))
                return type != DEVICE_TYPE_MATRIX;
            return true;
        }

        private static string DescribeCategory(string name, uint type)
        {
            if (type == DEVICE_TYPE_WALLPAPER || string.Equals(name, "WallPaper", StringComparison.OrdinalIgnoreCase)) return "wallpaper";
            if (type == DEVICE_TYPE_MATRIX) return "matrix";
            uint cat = type & DEVICE_TYPE_CATEGORY_MASK;
            if (cat == DEVICE_CATEGORY_KEYBOARD) return "keyboard";
            if (cat == 0x90000) return "mouse";
            if (cat == 0x10000) return "motherboard";
            if (cat == 0x20000) return "gpu";
            if (cat == 0x70000) return "dram";
            if (cat == 0xB0000) return "chassis";
            if (cat == 0x40000) return "headset";
            return "aura-device";
        }

        private static string Sanitize(string raw)
        {
            return string.IsNullOrEmpty(raw) ? "Unknown" : raw.Replace(' ', '_');
        }

        public void RenderAll(SyncState state, float phase, float fade)
        {
            var frame = new FrameParams
            {
                State = state,
                Stops = BeamPalettes.Resolve(state),
                Phase = phase,
                Fade = fade,
                ThicknessScale = Math.Max(0.25f, Math.Min(2.0f, state.Thickness / 100f)),
                Brightness = Math.Max(0.1f, Math.Min(1.0f, state.Brightness / 100f)),
                Style = state.Style,
                ShowQuotaIdle = string.Equals(state.IdleMode, "quota", StringComparison.OrdinalIgnoreCase),
            };
            for (int i = 0; i < _devices.Count; i++)
            {
                BeamRenderer.RenderFrame(_devices[i], frame);
            }
        }

        public void Dispose()
        {
            ReleaseControl();
            if (_sdk == null) return;
            try { Marshal.FinalReleaseComObject(_sdk); } catch { }
            _sdk = null;
        }
    }
}
