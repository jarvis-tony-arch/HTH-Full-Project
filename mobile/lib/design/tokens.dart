import 'package:flutter/widgets.dart';

/// HTH design tokens: deep navy canvas, warm cream text, one coral accent.
/// Every screen takes its colours, radii, spacing and motion from here.
class T {
  T._();

  // ─── Colour ───────────────────────────────────────────────────────
  static const navy950 = Color(0xFF0B1230); // deepest background
  static const navy900 = Color(0xFF121B45); // main background
  static const navy700 = Color(0xFF26325F); // raised surfaces, borders
  static const slate = Color(0xFF34457F); // lighter slate-blue glow, left of the canvas
  static const cream50 = Color(0xFFFFF8EC); // primary text, headlines
  static const cream200 = Color(0xFFE9DEC8); // secondary text
  static const label = Color(0xB3E9DEC8); // small labels: cream-200 at 70%
  static const coral500 = Color(0xFFFF6B57); // accent: CTAs, active, badges, progress
  static const coral400 = Color(0xFFFF8A77); // glow
  static const coralSoft = Color(0x29FF6B57); // coral tint for small badges

  static const glass = Color(0x14FFFFFF); // rgba(255,255,255,0.08)
  static const glassRaised = Color(0x24FFFFFF); // active pill, pressed glass
  static const glassBorder = Color(0x24FFFFFF); // rgba(255,255,255,0.14)

  // Verdicts keep their own meaning (used for nothing else), tuned for navy.
  static const good = Color(0xFF5ED39A);
  static const caution = Color(0xFFF5BE5B);
  static const bad = Color(0xFFFF7B8A);
  static const neutral = Color(0xFFA9AFC4);

  // ─── Shape and space (8px grid) ───────────────────────────────────
  static const rCard = 22.0;
  static const rSmall = 14.0;
  static const rPill = 999.0;
  static const s1 = 8.0, s2 = 16.0, s3 = 24.0, s4 = 32.0, s5 = 40.0;
  static const gutter = 20.0;
  static const navClearance = 112.0; // space kept free above the floating bottom bar

  static const shadow = [
    BoxShadow(color: Color(0x40050A1E), blurRadius: 32, offset: Offset(0, 16)),
    BoxShadow(color: Color(0x26050A1E), blurRadius: 8, offset: Offset(0, 2)),
  ];
  static List<BoxShadow> glow([double strength = 1]) => [
        BoxShadow(color: coral500.withValues(alpha: 0.32 * strength), blurRadius: 22 * strength, offset: const Offset(0, 6)),
      ];

  // ─── Motion ───────────────────────────────────────────────────────
  static const enter = Cubic(0.22, 1, 0.36, 1); // entrances
  static const loop = Curves.easeInOut; // ambient loops
  static const micro = Duration(milliseconds: 180);
  static const transition = Duration(milliseconds: 400);
  static const hero = Duration(milliseconds: 700);
  static const stagger = Duration(milliseconds: 70);
  static const ambient = Duration(seconds: 24);

  static bool reduceMotion(BuildContext context) => MediaQuery.maybeDisableAnimationsOf(context) ?? false;

  /// Hero headline size: scales with screen width (40–56 on phones).
  static double heroSize(BuildContext context) => (MediaQuery.sizeOf(context).width * 0.12).clamp(40.0, 56.0);
}

/// False while the splash is on screen; Home's entrance stagger waits for it.
class AppIntro {
  AppIntro._();
  static final ready = ValueNotifier<bool>(true);
}
