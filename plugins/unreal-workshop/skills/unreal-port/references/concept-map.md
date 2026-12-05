# Web game ↔ Unreal (HandGame style)

How each part of one of the owner's web games (one `index.html`, three.js r128, the VR-Portal engine `VRE`) maps to
Unreal C++ as HandGame does it (UE 5.2, module `HandGame`, no Blueprint assets, everything spawned in code).

## Space and units (get these right first)

| Web (three.js) | Unreal | Convert |
|---|---|---|
| metres | centimetres | × 100 |
| +X right, +Y up, −Z forward (right-handed) | +X forward, +Y right, +Z up (left-handed) | `UE = FVector(-z, x, y) * 100` |
| gravity `G` m/s² | cm/s² | × 100 (Skeet `G = 2.9` → 290) |
| `PerspectiveCamera(fov)`: **vertical** FOV | `UCameraComponent::FieldOfView`: **horizontal** FOV | `hfov = 2·atan(tan(vfov/2)·aspect)` |
| radians for `rotation.x` etc. | degrees in `FRotator(Pitch, Yaw, Roll)` | `FMath::RadiansToDegrees` |
| `D = Math.PI/180`, angles in degrees with `* D` | `FMath::DegreesToRadians` | keep the game's degrees as degrees |
| `dt = Math.min(0.05, …)` | `Tick(float Dt)` | `Dt = FMath::Min(Dt, 0.05f)` keeps the same clamp |

## Structure

| Web | Unreal (HandGame) |
|---|---|
| `index.html`, one file | one `.h/.cpp` pair per part in `Source/HandGame/` (build in modules: a new game is new files, not more lines in `HandGameMode.cpp`) |
| `S` state object, `S.phase` | members on the game's class; `enum class E<Game>Phase` |
| `frame(now)` via `requestAnimationFrame` | `Tick(float Dt)` on the game mode or the game's actor |
| `newRound()`, `makePlan()` | `StartGame(EHandGame::…)` / `Restart()` like Bubbles and Basket |
| `scene.add(mesh)` / `scene.remove` | `SpawnProp(...)` into `Props` (cleared on restart); `Destroy()` |
| `new THREE.Mesh(SphereGeometry/BoxGeometry/CylinderGeometry)` | `AStaticMeshActor` with `/Engine/BasicShapes/Sphere`, `Cube`, `Cylinder` (100 cm across: scale = metres) |
| `MeshLambertMaterial({color})` | `UMaterialInstanceDynamic` of `/Engine/BasicShapes/BasicShapeMaterial`, colour parameter (`SpawnProp(..., FLinearColor)`) |
| bits of a broken thing (`S.bits`) | HandGame's `FFragment` list + `TickFragments` (the pop burst) |
| `Math.random()` | `FMath::FRandRange` (or an `FRandomStream` with a seed, so tests repeat) |
| `GridHelper`, sky colour, fog | a ground plane prop; `AExponentialHeightFog` / a sky sphere only if cheap (house rule: smooth first) |
| level files | none: HandGame uses `/Engine/Maps/Templates/Template_Default` and spawns all in `BeginPlay` |

## Input: the head aims, the hand gives orders

| Web (VRE) | Unreal |
|---|---|
| `VRE.head` (phone orientation) / gaze crosshair at the view's centre | flat screen: the fixed `ACameraActor` (HandGame); headset: HMD-driven camera. Gaze dwell = trace along the camera forward each tick + a dwell timer |
| `VRE.hands` / hand cursor (0..1 in the camera picture) | `AHandInput::Cursor` (0..1 across the play area, top-left origin), valid while `bHandVisible`; HandGame maps it through reach calibration (`CalibratedCursor`) |
| pinch (thumb to index) | `/hub/pinch/start` → `AHandInput` broadcasts its `OnPinchStart` delegate; `AHandGameMode::OnPinchStart(bool bRight, bool bDeliberate)` handles it; `bPinching`, `PinchStrength` |
| finger-gun thumb drop, swipe speed, two-hand `handCursors` | **not in the OSC stream** (cursor, pinch, face, status only). Map to a deliberate pinch, or add a message to hand-hub first (a change there, not here) |
| a false or doubtful sighting does nothing | act only on `bDeliberate` pinches; when `!bHandVisible` or `StatusProblem()` is not empty, hold still and say so on the HUD |
| the viewer's button (screen tap) | a key or mouse click in `AHandPlayerController::SetupInputComponent` (`BindKey`) |
| `/hub/face` (HandTracker only) | `AHandInput::Face`, `DistanceCm`: the player's distance, for sizing (see unreal-house-rules) |
| camera picture behind the scene | `AHandInput::WebcamTexture` on `WebcamPlane` (V key cycles it) |

## Sound, words, saving, versions, tests

| Web | Unreal |
|---|---|
| `VRE.sound` `tone(type,f0,f1,dur,gain)`, `hiss(...)`, `sfx(name)` | `AHandGameMode::PlayTone(F0, F1, Seconds, Volume, bBreathy)` on a `USoundWaveProcedural`: one `PlayTone` recipe per named sound; no audio files |
| `panOf(position)` (left/right) | `UGameplayStatics::PlaySoundAtLocation` with attenuation, or pan on the tone; optional |
| `textPlane` HUD in the view | `AHandHUD::DrawHUD` (`DrawText`, sized in degrees) or a `UTextRenderComponent` in the world |
| `VRE.store` / `localStorage` keys (`skeetVRRounds`) | a `USaveGame` subclass + `UGameplayStatics::SaveGameToSlot`, or JSON in `Saved/` like HandGame's calibration |
| `const VERSION = 'v0.29'` | `ProjectVersion` in `Config/DefaultGame.ini` `[/Script/EngineSettings.GeneralProjectSettings]`, shown on the HUD and saved with each round |
| URL switches `?n=6`, `?stereo=0` | command-line switches: `FParse::Value(FCommandLine::Get(), TEXT("n="), N)` |
| `window.__game` test hook (`look`, `hand`, `fire`, state) | console commands: `UFUNCTION(Exec)` on the player controller (`SkeetLook 10 5`, `SkeetFire`), plus automation tests that call the same functions |
| `driver.cjs` (Playwright, stand-in hand) | `IMPLEMENT_SIMPLE_AUTOMATION_TEST` in `Source/HandGame/Tests/`; run headless (see unreal-port SKILL.md), or the automation toolset over unreal-mcp |
| two-eyed view, lens fitting, Cardboard | not ported: a headset port uses Unreal's XR plugins, a separate decision for the owner |
| `VRE.host` (inside the VR Portal home) | none; the Unreal game is its own program |
