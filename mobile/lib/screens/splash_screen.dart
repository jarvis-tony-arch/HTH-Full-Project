import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../design/background.dart';
import '../design/logo.dart';
import '../design/motion_gate.dart';
import '../design/tokens.dart';
import '../features/home/home_shell.dart';
import '../features/intro/first_run.dart';
import 'main_shell.dart';
import 'onboarding_screen.dart';

/// Old entry point, kept for the "Company triage mode" link.
/// [origin]: where the reveal grows from (what was tapped), in screen coordinates.
Future<void> openTriageMode(BuildContext context, {Offset? origin}) async {
  final prefs = await SharedPreferences.getInstance();
  final seen = prefs.getBool('onboarded') ?? false;
  if (!context.mounted) return;
  MainShell.tab.value = 0;
  Navigator.of(context).push(ModeSwitchRoute(
    origin: origin,
    builder: (_) => AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(statusBarColor: Colors.transparent),
      child: seen ? const MainShell() : const OnboardingScreen(),
    ),
  ));
}

/// App root: Home, with the splash sequence playing on top of it the first
/// time. When the splash lifts away, Home is already there and staggers in.
class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});
  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> {
  bool _splash = true;

  @override
  void initState() {
    super.initState();
    AppIntro.ready.value = false; // Home waits for the splash before revealing
  }

  @override
  Widget build(BuildContext context) {
    return Stack(children: [
      const SnapshotWhileMoving(child: HomeShell()),
      if (_splash)
        Positioned.fill(
          // Material gives the splash text the app's text style.
          child: Material(
            type: MaterialType.transparency,
            child: SplashOverlay(onDone: () {
              AppIntro.ready.value = true;
              if (mounted) setState(() => _splash = false);
              FirstRun.showIfNew(context); // first-time intro (features/intro/first_run.dart)
            }),
          ),
        ),
    ]);
  }
}

/// The ~2.6s sequence: fade in from deep navy, the mark draws itself and
/// fills, "HTH" sharpens in letter by letter, a coral line sweeps, a coral
/// light pulses once, then the logo shrinks and the splash lifts away.
/// Only opacity/transform animate (plus a brief blur on three letters).
class SplashOverlay extends StatefulWidget {
  final VoidCallback onDone;
  const SplashOverlay({super.key, required this.onDone});
  @override
  State<SplashOverlay> createState() => _SplashOverlayState();
}

class _SplashOverlayState extends State<SplashOverlay> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this);
  bool _released = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_c.duration != null) return;
    _c.duration = Duration(milliseconds: T.reduceMotion(context) ? 900 : 2600);
    _c.addListener(_tick);
    _c.addStatusListener((s) {
      if (s == AnimationStatus.completed) widget.onDone();
    });
    _c.forward();
  }

  void _tick() {
    // Let Home start its entrance as the splash begins to lift.
    if (!_released && _c.value >= (T.reduceMotion(context) ? 0.5 : 0.82)) {
      _released = true;
      AppIntro.ready.value = true;
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  double _iv(double a, double b, [Curve curve = T.enter]) => curve.transform(((_c.value - a) / (b - a)).clamp(0.0, 1.0));

  @override
  Widget build(BuildContext context) {
    final reduce = T.reduceMotion(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(statusBarColor: Colors.transparent),
      child: AnimatedBuilder(
        animation: _c,
        builder: (context, _) => reduce ? _reduced(context) : _full(context),
      ),
    );
  }

  Widget _reduced(BuildContext context) {
    return Opacity(
      opacity: 1 - _iv(0.55, 1, Curves.easeOut),
      child: AnimatedBackground(
        animate: false,
        child: Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
          const LogoMark(size: 104),
          const SizedBox(height: 28),
          _name(1),
        ])),
      ),
    );
  }

  Widget _full(BuildContext context) {
    final h = MediaQuery.sizeOf(context).height;
    final exitLogo = _iv(0.80, 0.90, Curves.easeInCubic);
    final lift = _iv(0.84, 1.0, Curves.easeInCubic);
    final pulse = _iv(0.48, 0.80, Curves.easeOut);
    final pulseOpacity = (pulse < 0.35 ? pulse / 0.35 : (1 - pulse) / 0.65) * 0.55;
    return ClipRect(
      child: Transform.translate(
        offset: Offset(0, -h * lift),
        child: AnimatedBackground(
          animate: false,
          child: Stack(fit: StackFit.expand, children: [
            Center(
              child: Opacity(
                opacity: 1 - exitLogo,
                child: Transform.scale(
                  scale: 1 - 0.12 * exitLogo,
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    SizedBox(
                      width: 220,
                      height: 150,
                      child: Stack(alignment: Alignment.center, clipBehavior: Clip.none, children: [
                        // Coral light pulsing once behind the mark.
                        Opacity(
                          opacity: pulseOpacity.clamp(0.0, 1.0),
                          child: Transform.scale(
                            scale: 0.6 + 0.7 * pulse,
                            child: const DecoratedBox(
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                gradient: RadialGradient(colors: [Color(0xCCFF6B57), Color(0x00FF6B57)]),
                              ),
                              child: SizedBox(width: 220, height: 220),
                            ),
                          ),
                        ),
                        LogoMark(
                          size: 104,
                          draw: _iv(0.10, 0.42, Curves.easeInOutCubic),
                          fill: _iv(0.38, 0.54, Curves.easeOut),
                          tick: _iv(0.48, 0.60, Curves.easeOutCubic),
                        ),
                      ]),
                    ),
                    const SizedBox(height: 22),
                    _name(null),
                    const SizedBox(height: 18),
                    _sweep(),
                    const SizedBox(height: 18),
                    Opacity(
                      opacity: _iv(0.56, 0.70),
                      child: const Text('Know before you buy',
                          style: TextStyle(color: T.label, fontSize: 13, letterSpacing: 2.4, fontWeight: FontWeight.w500)),
                    ),
                  ]),
                ),
              ),
            ),
            // Fade in from deep navy (the colour of the system launch screen).
            IgnorePointer(child: Opacity(opacity: 1 - _iv(0, 0.15, Curves.easeOut), child: const ColoredBox(color: T.navy950))),
          ]),
        ),
      ),
    );
  }

  /// "HTH", each letter fading up from a blur, 30ms apart.
  Widget _name(double? fixed) {
    const letters = ['H', 'T', 'H'];
    return Semantics(
      label: 'HTH',
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        for (var i = 0; i < letters.length; i++)
          Builder(builder: (_) {
            final start = 0.40 + i * 0.0115;
            final t = fixed ?? _iv(start, start + 0.22);
            final blur = 6 * (1 - t);
            Widget letter = Padding(
              padding: const EdgeInsets.symmetric(horizontal: 4),
              child: Text(letters[i],
                  style: const TextStyle(
                      color: T.cream50, fontSize: 44, fontWeight: FontWeight.w500, letterSpacing: 2, height: 1)),
            );
            if (blur > 0.05) {
              letter = ImageFiltered(imageFilter: ui.ImageFilter.blur(sigmaX: blur, sigmaY: blur), child: letter);
            }
            return Opacity(
              opacity: t,
              child: Transform.translate(offset: Offset(0, 14 * (1 - t)), child: letter),
            );
          }),
      ]),
    );
  }

  /// Thin coral line sweeping left to right with a soft glow.
  Widget _sweep() {
    final t = _iv(0.46, 0.76, Curves.easeInOutCubic);
    return SizedBox(
      width: 140,
      height: 2,
      child: Stack(children: [
        Container(color: T.glassBorder),
        FractionallySizedBox(
          widthFactor: t,
          child: Container(
            decoration: BoxDecoration(
              color: T.coral500,
              borderRadius: BorderRadius.circular(2),
              boxShadow: [BoxShadow(color: T.coral500.withValues(alpha: 0.8), blurRadius: 10, spreadRadius: 1)],
            ),
          ),
        ),
      ]),
    );
  }
}
