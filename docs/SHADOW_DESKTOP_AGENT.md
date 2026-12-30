# STRYVEN — SHADOW Windows Desktop Companion Agent Architecture

**Status:** `BLOCKED BY MISSING CREDENTIALS OR ENVIRONMENT` (Architecture Documented — Native Build Pending; `dotnet` CLI is not installed in this Linux container.)

## 1. Design Principles
- **Native lightweight stack:** C# / .NET 8 (`net8.0-windows10.0.19041.0`) Windows System Tray application (`NotifyIcon` / WinUI 3 minimal popup). Zero Electron, zero embedded WebView2 required for background presence.
- **Explicit privacy & consent:** Zero keylogging, zero hidden screenshots, zero screen recording, zero silent process snooping, zero telemetry without opt-in.
- **Shared STRYVEN identity:** Uses the exact same Supabase Auth account via **OAuth 2.0 PKCE + Windows Credential Manager** (`PasswordVault` / DPAPI encrypted storage). Never embeds service-role keys or Gemini API keys.
- **Server-side AI & data authority:** Calls the existing `shadow-ai` Edge Function (`POST /functions/v1/shadow-ai`) with the user's Supabase JWT Bearer token and respects the exact same owner-only RLS policies.

## 2. Core Components
```
Stryven.ShadowAgent/
├── Program.cs                  // Single-instance Mutex + DI host + Tray icon lifecycle
├── Auth/
│   ├── PkceLoopbackAuth.cs     // Local loopback redirect auth + Windows Credential Manager
│   └── TokenRefresher.cs       // Background JWT refresh (zero plaintext token files)
├── Services/
│   ├── ShadowApiClient.cs      // Typed HttpClient -> shadow-ai & shadow-push endpoints
│   ├── EventPollingService.cs  // Polls verified shadow_reactions & respects quiet hours
│   ├── ToastService.cs         // Native Windows Toast notifications (Microsoft.Toolkit.Uwp.Notifications)
│   └── SpeechService.cs        // Optional System.Speech / Windows.Media.SpeechSynthesis TTS
└── UI/
    ├── TrayMenuFactory.cs      // Open STRYVEN, Quick Briefing, Mute Voice, Quiet Hours, Sign Out
    └── DeepLinkLauncher.cs     // Opens https://stryven.vercel.app/?view=<allowed_view>
```

## 3. Security & Controlled Action Contract
1. **Allowlisted deep links only:** `dashboard`, `quests`, `rules`, `workout`, `study`, `leaderboard`, `profile`, `settings`.
2. **Forbidden operations:** No local SQL execution, no XP/rank mutation, no file-system crawling, no hidden microphone listening (push-to-talk only when explicitly clicked).
3. **Quiet hours:** Mirrors `shadow_preferences.proactive.quietHoursStart` / `quietHoursEnd` before displaying Windows Toasts or speaking alerts.
4. **Honest offline behavior:** If network or `shadow-ai` returns `503 AI_UNCONFIGURED`, tray badge turns muted slate and disables live AI prompts until reachable.

## 4. Build & Packaging Steps (On a Windows Machine with .NET 8 SDK)
1. Install **.NET 8 SDK** and Visual Studio 2022 (`.NET desktop development` workload).
2. Create project: `dotnet new winforms -n Stryven.ShadowAgent -f net8.0-windows10.0.19041.0`
3. Add packages:
   - `Microsoft.Toolkit.Uwp.Notifications`
   - `System.Security.Cryptography.ProtectedData`
4. Configure `appsettings.json` with **public** `SupabaseUrl` and `SupabaseAnonKey` only (no secrets).
5. Build signed single-file release:
   `dotnet publish -c Release -r win-x64 --self-contained false -p:PublishSingleFile=true`
6. Optional startup toggle via `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` (explicit opt-in checkbox inside tray menu only).
