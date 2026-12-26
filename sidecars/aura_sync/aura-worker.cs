// agy-powertools 流光渲染引擎（支持 2D 单键键盘、四区/单区键盘、灯带、外设与 A 面矩阵）

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Text.RegularExpressions;
using System.Threading;

namespace AgyAuraSync
{
    internal struct RgbColor
    {
        public float R, G, B;
        public RgbColor(float r, float g, float b) { R = r; G = g; B = b; }
    }

    internal struct ColorStop
    {
        public float R, G, B, A;
        public static ColorStop Create(RgbColor rgb, float a)
        {
            return new ColorStop { R = rgb.R, G = rgb.G, B = rgb.B, A = a };
        }
    }

    internal sealed class SyncState
    {
        public bool Enabled = true;
        public bool Active;
        public string Palette = "gemini";
        public string Style = "perimeter";
        public string IdleMode = "release";
        public string DeviceFilter = "keyboard";
        public int Speed = 100;
        public int Thickness = 100;
        public int Brightness = 100;
        public int Fps = 30;
        public int QuotaPercent = -1;
        public string QuotaTone = "ok";
        public byte AccentR = 66;
        public byte AccentG = 133;
        public byte AccentB = 244;
    }

    internal sealed class FrameParams
    {
        public SyncState State;
        public ColorStop[] Stops;
        public float Phase;
        public float Fade;
        public float ThicknessScale;
        public float Brightness;
        public string Style;
        public bool ShowQuotaIdle;
    }

    internal static class BeamPalettes
    {
        private static ColorStop Stop(float r, float g, float b)
        {
            return ColorStop.Create(new RgbColor(r, g, b), 1f);
        }

        private static ColorStop SoftStop(float r, float g, float b)
        {
            return ColorStop.Create(new RgbColor(r, g, b), 0.45f);
        }

        private static readonly Dictionary<string, ColorStop[]> Presets = new Dictionary<string, ColorStop[]>(StringComparer.OrdinalIgnoreCase)
        {
            { "gemini", new[] {
                Stop(0.26f, 0.52f, 0.96f), Stop(0.61f, 0.45f, 0.80f),
                Stop(0.92f, 0.26f, 0.21f), Stop(0.98f, 0.55f, 0.20f),
                Stop(0.98f, 0.74f, 0.02f), Stop(0.20f, 0.66f, 0.33f),
            }},
            { "aurora", new[] {
                Stop(0.16f, 0.88f, 0.62f), Stop(0.15f, 0.74f, 0.98f),
                Stop(0.46f, 0.38f, 0.98f), Stop(0.86f, 0.44f, 0.98f),
            }},
            { "colorful", new[] {
                Stop(0.20f, 0.82f, 0.44f), Stop(0.18f, 0.58f, 0.95f),
                Stop(0.68f, 0.34f, 0.95f), Stop(0.98f, 0.34f, 0.64f),
                Stop(0.98f, 0.62f, 0.22f),
            }},
            { "neon", new[] {
                Stop(0.00f, 0.84f, 0.98f), Stop(0.28f, 0.40f, 1.00f),
                Stop(0.82f, 0.20f, 0.98f), Stop(0.98f, 0.20f, 0.58f),
            }},
        };

        private static readonly Dictionary<string, ColorStop[]> QuotaPresets = new Dictionary<string, ColorStop[]>(StringComparer.OrdinalIgnoreCase)
        {
            { "ok", new[] {
                SoftStop(0.05f, 0.58f, 0.53f), Stop(0.06f, 0.73f, 0.51f),
                Stop(0.20f, 0.83f, 0.60f), SoftStop(0.06f, 0.73f, 0.51f),
            }},
            { "warning", new[] {
                SoftStop(0.85f, 0.47f, 0.02f), Stop(0.96f, 0.62f, 0.04f),
                Stop(0.98f, 0.75f, 0.14f), SoftStop(0.96f, 0.62f, 0.04f),
            }},
            { "critical", new[] {
                SoftStop(0.86f, 0.15f, 0.15f), Stop(0.94f, 0.27f, 0.27f),
                Stop(0.97f, 0.44f, 0.44f), SoftStop(0.94f, 0.27f, 0.27f),
            }},
        };

        public static ColorStop[] Resolve(SyncState state)
        {
            if (string.Equals(state.Palette, "waiting", StringComparison.OrdinalIgnoreCase))
                return QuotaPresets["warning"];
            if (string.Equals(state.Palette, "quota", StringComparison.OrdinalIgnoreCase)
                && QuotaPresets.ContainsKey(state.QuotaTone))
                return QuotaPresets[state.QuotaTone];
            if (string.Equals(state.Palette, "accent", StringComparison.OrdinalIgnoreCase)
                || string.Equals(state.Palette, "quota", StringComparison.OrdinalIgnoreCase))
                return BuildAccentStops(state);
            ColorStop[] stops;
            return Presets.TryGetValue(state.Palette, out stops) ? stops : Presets["gemini"];
        }

        private static ColorStop[] BuildAccentStops(SyncState state)
        {
            float r = state.AccentR / 255f, g = state.AccentG / 255f, b = state.AccentB / 255f;
            float hr = Math.Min(1f, r * 1.18f + 0.12f);
            float hg = Math.Min(1f, g * 1.18f + 0.12f);
            float hb = Math.Min(1f, b * 1.18f + 0.12f);
            return new[] {
                ColorStop.Create(new RgbColor(r, g, b), 0.35f), Stop(r, g, b),
                Stop(hr, hg, hb), ColorStop.Create(new RgbColor(r, g, b), 0.35f),
            };
        }

        public static ColorStop ResolveQuotaSolid(string tone)
        {
            if (string.Equals(tone, "critical", StringComparison.OrdinalIgnoreCase)) return Stop(0.94f, 0.27f, 0.27f);
            if (string.Equals(tone, "warning", StringComparison.OrdinalIgnoreCase)) return Stop(0.96f, 0.62f, 0.04f);
            return Stop(0.06f, 0.73f, 0.51f);
        }

        public static ColorStop Sample(ColorStop[] stops, float t)
        {
            if (stops.Length == 1) return stops[0];
            float clamped = Math.Max(0f, Math.Min(1f, t));
            float scaled = clamped * (stops.Length - 1);
            int idx = Math.Min(stops.Length - 2, (int)Math.Floor(scaled));
            float frac = scaled - idx;
            ColorStop a = stops[idx], b = stops[idx + 1];
            return ColorStop.Create(
                new RgbColor(a.R + (b.R - a.R) * frac, a.G + (b.G - a.G) * frac, a.B + (b.B - a.B) * frac),
                a.A + (b.A - a.A) * frac
            );
        }
    }

    internal static class BeamRenderer
    {
        private const float BEAM_ARC_LENGTH = 0.34f;
        private const float BASE_CYCLE_SECONDS = 2.8f;
        private const float FADE_IN_SECONDS = 0.32f;
        private const float FADE_OUT_SECONDS = 0.55f;
        private const float AMBIENT_FLOOR = 0.08f;

        public static float AdvancePhase(float phase, float dt, int speedPercent)
        {
            float speedScale = Math.Max(0.25f, Math.Min(2.0f, speedPercent / 100f));
            return (phase + (dt * speedScale) / BASE_CYCLE_SECONDS) % 1.0f;
        }

        public static float AdvanceFade(float fade, float dt, bool active)
        {
            return active
                ? Math.Min(1.0f, fade + dt / FADE_IN_SECONDS)
                : Math.Max(0.0f, fade - dt / FADE_OUT_SECONDS);
        }

        public static void PrecomputeGeometry(CachedDevice dev)
        {
            int count = dev.Lights.Length;
            dev.NormX = new float[count];
            dev.NormY = new float[count];
            dev.PerimParam = new float[count];
            dev.EdgeDist = new float[count];

            int w = Math.Max(1, dev.Width), h = Math.Max(1, dev.Height);
            for (int i = 0; i < count; i++)
            {
                if (dev.IsSingleZone || dev.IsLinearStrip)
                {
                    float pos = count > 1 ? (float)i / (count - 1) : 0.5f;
                    dev.NormX[i] = pos;
                    dev.NormY[i] = 0.1f;
                    dev.PerimParam[i] = count > 1 ? (float)i / count : 0f;
                    dev.EdgeDist[i] = 0f;
                    continue;
                }
                float nx = w > 1 ? (float)(i % w) / (w - 1) : 0.5f;
                float ny = h > 1 ? (float)(i / w) / (h - 1) : 0.5f;
                dev.NormX[i] = nx;
                dev.NormY[i] = ny;
                dev.EdgeDist[i] = Math.Min(Math.Min(nx, 1f - nx), Math.Min(ny, 1f - ny)) * 2f;
                float angle = (float)Math.Atan2(ny * 2f - 1f, nx * 2f - 1f);
                float norm = (angle / (2f * (float)Math.PI)) + 1f;
                dev.PerimParam[i] = norm - (float)Math.Floor(norm);
            }
        }

        public static void RenderFrame(CachedDevice dev, FrameParams frame)
        {
            float easedFade = frame.Fade * frame.Fade * (3f - 2f * frame.Fade);
            float bri = frame.Brightness;

            for (int i = 0; i < dev.Lights.Length; i++)
            {
                RgbColor pixel = new RgbColor(0f, 0f, 0f);
                if (easedFade > 0.001f)
                {
                    RgbColor beam = EvaluateBeamPixel(dev, i, frame);
                    pixel = new RgbColor(beam.R * easedFade, beam.G * easedFade, beam.B * easedFade);
                }
                if (frame.ShowQuotaIdle && easedFade < 0.99f)
                {
                    float w = 1f - easedFade;
                    RgbColor quota = EvaluateQuotaPixel(dev, i, frame.State);
                    pixel = new RgbColor(pixel.R + quota.R * w, pixel.G + quota.G * w, pixel.B + quota.B * w);
                }
                dev.Lights[i].Color = PackBgr(new RgbColor(pixel.R * bri, pixel.G * bri, pixel.B * bri));
            }
            dev.Device.Apply();
        }

        private static RgbColor EvaluateBeamPixel(CachedDevice dev, int index, FrameParams frame)
        {
            // 单区设备（如单区 TUF 键盘/鼠标）或 pulse 模式：全色带平滑循环呼吸
            if (dev.IsSingleZone || string.Equals(frame.Style, "pulse", StringComparison.OrdinalIgnoreCase))
            {
                float wave = 0.45f + 0.55f * (float)(0.5 + 0.5 * Math.Sin(2.0 * Math.PI * frame.Phase));
                ColorStop pc = BeamPalettes.Sample(frame.Stops, frame.Phase);
                return new RgbColor(pc.R * wave, pc.G * wave, pc.B * wave);
            }

            bool isWave = dev.IsLinearStrip || string.Equals(frame.Style, "wave", StringComparison.OrdinalIgnoreCase);
            float param = isWave ? dev.NormX[index] : dev.PerimParam[index];
            float delta = param - frame.Phase;
            delta -= (float)Math.Floor(delta);

            float arcStart = 1.0f - BEAM_ARC_LENGTH;
            float headWeight = 0f, sampleT = delta;
            if (delta >= arcStart)
            {
                sampleT = (delta - arcStart) / BEAM_ARC_LENGTH;
                headWeight = (float)Math.Pow(Math.Sin(Math.PI * sampleT), 1.2);
            }
            float radial = isWave ? 1.0f : (float)Math.Exp(-dev.EdgeDist[index] / (0.28f * frame.ThicknessScale + 0.18f));
            float floor = dev.IsLinearStrip ? 0.22f : AMBIENT_FLOOR;
            float intensity = Math.Min(1f, headWeight * (0.35f + 0.65f * radial) + floor * (0.4f + 0.6f * radial));
            ColorStop c = BeamPalettes.Sample(frame.Stops, sampleT);
            float gain = intensity * Math.Max(0.25f, Math.Min(1f, c.A));
            return new RgbColor(c.R * gain, c.G * gain, c.B * gain);
        }

        private static RgbColor EvaluateQuotaPixel(CachedDevice dev, int index, SyncState state)
        {
            ColorStop solid = BeamPalettes.ResolveQuotaSolid(state.QuotaTone);
            float ratio = state.QuotaPercent >= 0 ? state.QuotaPercent / 100f : 1.0f;
            if (dev.IsSingleZone) return new RgbColor(solid.R * 0.65f, solid.G * 0.65f, solid.B * 0.65f);
            float gain = dev.NormY[index] <= 0.28f
                ? (dev.NormX[index] <= ratio ? 0.85f : 0.05f)
                : 0.12f;
            return new RgbColor(solid.R * gain, solid.G * gain, solid.B * gain);
        }

        private static uint PackBgr(RgbColor rgb)
        {
            uint r = (uint)Math.Max(0, Math.Min(255, (int)Math.Round(rgb.R * 255f)));
            uint g = (uint)Math.Max(0, Math.Min(255, (int)Math.Round(rgb.G * 255f)));
            uint b = (uint)Math.Max(0, Math.Min(255, (int)Math.Round(rgb.B * 255f)));
            return (b << 16) | (g << 8) | r;
        }
    }

    internal static class JsonStateParser
    {
        private static readonly Regex BoolRegex = new Regex("\"(enabled|active)\"\\s*:\\s*(true|false)", RegexOptions.IgnoreCase);
        private static readonly Regex StrRegex = new Regex("\"(palette|quotaTone|style|idle|device)\"\\s*:\\s*\"([^\"]*)\"");
        private static readonly Regex NumRegex = new Regex("\"(speed|thickness|brightness|fps|quotaPercent|accentR|accentG|accentB)\"\\s*:\\s*(-?\\d+)");

        public static bool TryApply(string line, SyncState target)
        {
            if (string.IsNullOrWhiteSpace(line) || !line.TrimStart().StartsWith("{")) return false;
            foreach (Match m in BoolRegex.Matches(line))
            {
                bool val = string.Equals(m.Groups[2].Value, "true", StringComparison.OrdinalIgnoreCase);
                if (m.Groups[1].Value == "enabled") target.Enabled = val;
                else if (m.Groups[1].Value == "active") target.Active = val;
            }
            ApplyStringFields(line, target);
            ApplyNumericFields(line, target);
            return true;
        }

        private static void ApplyStringFields(string line, SyncState target)
        {
            foreach (Match m in StrRegex.Matches(line))
            {
                string key = m.Groups[1].Value, val = m.Groups[2].Value;
                if (key == "palette" && !string.IsNullOrEmpty(val)) target.Palette = val;
                else if (key == "quotaTone") target.QuotaTone = val;
                else if (key == "style" && !string.IsNullOrEmpty(val)) target.Style = val;
                else if (key == "idle" && !string.IsNullOrEmpty(val)) target.IdleMode = val;
                else if (key == "device" && !string.IsNullOrEmpty(val)) target.DeviceFilter = val;
            }
        }

        private static void ApplyNumericFields(string line, SyncState target)
        {
            foreach (Match m in NumRegex.Matches(line))
            {
                int val;
                if (!int.TryParse(m.Groups[2].Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out val)) continue;
                string key = m.Groups[1].Value;
                if (key == "speed") target.Speed = val;
                else if (key == "thickness") target.Thickness = val;
                else if (key == "brightness") target.Brightness = Math.Max(10, Math.Min(100, val));
                else if (key == "fps") target.Fps = Math.Max(10, Math.Min(60, val));
                else if (key == "quotaPercent") target.QuotaPercent = val;
                else if (key == "accentR") target.AccentR = (byte)Math.Max(0, Math.Min(255, val));
                else if (key == "accentG") target.AccentG = (byte)Math.Max(0, Math.Min(255, val));
                else if (key == "accentB") target.AccentB = (byte)Math.Max(0, Math.Min(255, val));
            }
        }
    }

    internal static class Program
    {
        private const long IDLE_RELEASE_GRACE_MS = 2000;
        private static readonly object StateLock = new object();
        private static readonly SyncState SharedState = new SyncState();
        private static volatile bool StopRequested;

        [STAThread]
        private static int Main(string[] args)
        {
            bool probeOnly = false;
            string probeFilter = "keyboard";
            foreach (string arg in args)
            {
                if (arg == "--probe") probeOnly = true;
                else if (arg.StartsWith("--device=")) probeFilter = arg.Substring(9);
            }
            using (var controller = new AuraController())
            {
                Console.CancelKeyPress += (sender, e) => { e.Cancel = true; StopRequested = true; };
                AppDomain.CurrentDomain.ProcessExit += (sender, e) => controller.ReleaseControl();
                try
                {
                    controller.Initialize();
                    if (probeOnly) { controller.PrintProbe(probeFilter); return 0; }
                    StartStdinReader();
                    RunRenderLoop(controller);
                    return 0;
                }
                catch (Exception ex)
                {
                    Console.Error.WriteLine("AURA_WORKER_ERROR: " + ex.Message);
                    return 1;
                }
            }
        }

        private static void StartStdinReader()
        {
            var thread = new Thread(() =>
            {
                try
                {
                    string line;
                    while ((line = Console.ReadLine()) != null)
                    {
                        lock (StateLock) { JsonStateParser.TryApply(line, SharedState); }
                    }
                }
                catch { }
                StopRequested = true;
            });
            thread.IsBackground = true;
            thread.Start();
        }

        private static void RunRenderLoop(AuraController controller)
        {
            var sw = Stopwatch.StartNew();
            float phase = 0.62f, fade = 0f;
            long prevMs = 0, idleSinceMs = -1;
            Console.WriteLine("STATUS ready=true");

            while (!StopRequested)
            {
                SyncState snap = SnapshotState();
                long nowMs = sw.ElapsedMilliseconds;
                float dt = prevMs > 0 ? Math.Min(0.1f, Math.Max(0.001f, (nowMs - prevMs) / 1000f)) : 0.033f;
                prevMs = nowMs;

                bool keepIdle = snap.Enabled && string.Equals(snap.IdleMode, "quota", StringComparison.OrdinalIgnoreCase);
                fade = BeamRenderer.AdvanceFade(fade, dt, snap.Enabled && snap.Active);

                if (keepIdle || (snap.Enabled && snap.Active) || fade > 0.001f)
                {
                    idleSinceMs = -1;
                    if (!controller.EnsureControl(snap.DeviceFilter, nowMs))
                    {
                        Thread.Sleep(250);
                        continue;
                    }
                    phase = BeamRenderer.AdvancePhase(phase, dt, snap.Speed);
                    controller.RenderAll(snap, phase, fade);
                    Thread.Sleep(Math.Max(16, 1000 / Math.Max(10, Math.Min(60, snap.Fps))));
                    continue;
                }
                if (controller.HasControl)
                {
                    if (!snap.Enabled) controller.ReleaseControl();
                    else if (idleSinceMs < 0) idleSinceMs = nowMs;
                    else if (nowMs - idleSinceMs >= IDLE_RELEASE_GRACE_MS) controller.ReleaseControl();
                }
                Thread.Sleep(100);
            }
        }

        private static SyncState SnapshotState()
        {
            lock (StateLock)
            {
                return new SyncState
                {
                    Enabled = SharedState.Enabled,
                    Active = SharedState.Active,
                    Palette = SharedState.Palette,
                    Style = SharedState.Style,
                    IdleMode = SharedState.IdleMode,
                    DeviceFilter = SharedState.DeviceFilter,
                    Speed = SharedState.Speed,
                    Thickness = SharedState.Thickness,
                    Brightness = SharedState.Brightness,
                    Fps = SharedState.Fps,
                    QuotaPercent = SharedState.QuotaPercent,
                    QuotaTone = SharedState.QuotaTone,
                    AccentR = SharedState.AccentR,
                    AccentG = SharedState.AccentG,
                    AccentB = SharedState.AccentB,
                };
            }
        }
    }
}
