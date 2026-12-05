import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../design/glass.dart';
import '../../design/tokens.dart';

/// Screen colours, mapped onto the design tokens (navy canvas, cream text,
/// one coral accent). Kept as a small object so existing screens read
/// `RC.of(context).ink` etc.; there is one (dark, glass) look everywhere.
class RC {
  final Color bg, card, ink, muted, line, accent, accentSoft;
  final bool dark;
  const RC._(this.bg, this.card, this.ink, this.muted, this.line, this.accent, this.accentSoft, this.dark);

  static const navy = T.navy900;
  static const cream = T.cream50;
  static const coral = T.coral500;

  static const glass = RC._(T.navy900, T.glass, T.cream50, T.cream200, T.glassBorder, T.coral500, T.coralSoft, true);
  static const light = glass;
  static const darkTheme = glass;

  static RC of(BuildContext context) => glass;

  // Verdict colours (used for nothing else).
  static const good = T.good;
  static const caution = T.caution;
  static const bad = T.bad;
  static const grey = T.neutral;

  static Color verdict(String? c) => switch (c) {
        'green' => good,
        'amber' => caution,
        'red' => bad,
        _ => grey,
      };
}

/// The app's one theme: transparent scaffolds over the shared animated
/// background, glass cards, pill controls, cream type.
ThemeData glassTheme() {
  final base = ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    colorScheme: const ColorScheme.dark(
      primary: T.coral500,
      onPrimary: T.navy950,
      secondary: T.coral400,
      onSecondary: T.navy950,
      surface: T.navy900,
      onSurface: T.cream50,
      onSurfaceVariant: T.cream200,
      outline: T.glassBorder,
      outlineVariant: T.glassBorder,
      surfaceContainerHighest: T.navy700,
      error: T.bad,
    ),
    scaffoldBackgroundColor: Colors.transparent,
    canvasColor: T.navy900,
    focusColor: const Color(0x33FF6B57),
    splashFactory: InkSparkle.splashFactory,
  );
  final f = GoogleFonts.plusJakartaSansTextTheme(base.textTheme).apply(bodyColor: T.cream200, displayColor: T.cream50);
  TextStyle? head(TextStyle? s, double size, [FontWeight w = FontWeight.w500, double h = 1.08]) =>
      s?.copyWith(fontSize: size, fontWeight: w, height: h, letterSpacing: -0.03 * size, color: T.cream50);
  final text = _tabular(f.copyWith(
    displaySmall: head(f.displaySmall, 44, FontWeight.w500, 1.0),
    headlineLarge: head(f.headlineLarge, 36),
    headlineMedium: head(f.headlineMedium, 30),
    headlineSmall: head(f.headlineSmall, 24, FontWeight.w600, 1.15),
    titleLarge: f.titleLarge?.copyWith(fontSize: 20, fontWeight: FontWeight.w600, color: T.cream50, letterSpacing: -0.3),
    titleMedium: f.titleMedium?.copyWith(fontSize: 16.5, fontWeight: FontWeight.w700, color: T.cream50, letterSpacing: -0.1),
    titleSmall: f.titleSmall?.copyWith(fontWeight: FontWeight.w700, color: T.cream50),
    bodyLarge: f.bodyLarge?.copyWith(fontSize: 16, height: 1.5, color: T.cream200),
    bodyMedium: f.bodyMedium?.copyWith(fontSize: 15, height: 1.5, color: T.cream200),
    bodySmall: f.bodySmall?.copyWith(fontSize: 12, color: T.label),
    labelLarge: f.labelLarge?.copyWith(fontWeight: FontWeight.w700),
  ));
  final pill = RoundedRectangleBorder(borderRadius: BorderRadius.circular(T.rPill));
  return base.copyWith(
    textTheme: text,
    iconTheme: const IconThemeData(color: T.cream50),
    appBarTheme: AppBarTheme(
      backgroundColor: Colors.transparent,
      foregroundColor: T.cream50,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      systemOverlayStyle: SystemUiOverlayStyle.light.copyWith(
        statusBarColor: Colors.transparent,
        systemNavigationBarColor: T.navy950,
        systemNavigationBarIconBrightness: Brightness.light,
      ),
      titleTextStyle: GoogleFonts.plusJakartaSans(fontSize: 17, fontWeight: FontWeight.w600, color: T.cream50),
    ),
    cardTheme: CardThemeData(
      color: T.glass,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(T.rCard),
        side: const BorderSide(color: T.glassBorder),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: T.coral500,
        foregroundColor: T.navy950,
        disabledBackgroundColor: T.glass,
        minimumSize: const Size(52, 52),
        padding: const EdgeInsets.symmetric(horizontal: 24),
        shape: pill,
        textStyle: GoogleFonts.plusJakartaSans(fontSize: 16, fontWeight: FontWeight.w700),
      ).copyWith(overlayColor: const WidgetStatePropertyAll(Color(0x22FFF8EC))),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: T.cream50,
        backgroundColor: T.glass,
        minimumSize: const Size(48, 52),
        side: const BorderSide(color: T.glassBorder),
        shape: pill,
        textStyle: GoogleFonts.plusJakartaSans(fontSize: 15, fontWeight: FontWeight.w600),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: T.cream50,
        minimumSize: const Size(48, 48),
        shape: pill,
        textStyle: GoogleFonts.plusJakartaSans(fontSize: 15, fontWeight: FontWeight.w600),
      ),
    ),
    iconButtonTheme: IconButtonThemeData(
      style: IconButton.styleFrom(foregroundColor: T.cream50, minimumSize: const Size(48, 48)),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: const Color(0x0FFFFFFF),
      contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
      hintStyle: GoogleFonts.plusJakartaSans(color: T.label, fontSize: 15),
      labelStyle: GoogleFonts.plusJakartaSans(color: T.cream200),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: const BorderSide(color: T.glassBorder)),
      enabledBorder:
          OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: const BorderSide(color: T.glassBorder)),
      focusedBorder:
          OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: const BorderSide(color: T.coral500, width: 2)),
      suffixIconColor: T.cream200,
      prefixIconColor: T.cream200,
    ),
    chipTheme: base.chipTheme.copyWith(
      backgroundColor: T.glass,
      selectedColor: T.coralSoft,
      side: const BorderSide(color: T.glassBorder),
      shape: pill,
      labelStyle: GoogleFonts.plusJakartaSans(fontSize: 15, fontWeight: FontWeight.w600, color: T.cream50),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
    ),
    listTileTheme: const ListTileThemeData(iconColor: T.cream200, textColor: T.cream50),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? T.navy950 : T.cream200),
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? T.coral500 : T.glass),
      trackOutlineColor: const WidgetStatePropertyAll(T.glassBorder),
    ),
    dividerTheme: const DividerThemeData(color: T.glassBorder, space: 1),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: T.coral500, linearTrackColor: T.glassBorder),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: T.navy700,
      contentTextStyle: GoogleFonts.plusJakartaSans(color: T.cream50, fontSize: 14.5),
      actionTextColor: T.coral400,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(T.rSmall)),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: T.navy900,
      modalBackgroundColor: T.navy900,
      showDragHandle: true,
      dragHandleColor: T.glassBorder,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        side: BorderSide(color: T.glassBorder),
      ),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: T.navy900,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(T.rCard), side: const BorderSide(color: T.glassBorder)),
    ),
    expansionTileTheme: const ExpansionTileThemeData(iconColor: T.cream200, collapsedIconColor: T.cream200),
    pageTransitionsTheme: smoothTransitions,
  );
}

/// Tabular numbers in every style: prices, scores and counts keep the same
/// width while they change, so nothing jiggles.
TextTheme _tabular(TextTheme t) {
  TextStyle? f(TextStyle? s) => s?.copyWith(fontFeatures: const [FontFeature.tabularFigures()]);
  return t.copyWith(
    displayLarge: f(t.displayLarge),
    displayMedium: f(t.displayMedium),
    displaySmall: f(t.displaySmall),
    headlineLarge: f(t.headlineLarge),
    headlineMedium: f(t.headlineMedium),
    headlineSmall: f(t.headlineSmall),
    titleLarge: f(t.titleLarge),
    titleMedium: f(t.titleMedium),
    titleSmall: f(t.titleSmall),
    bodyLarge: f(t.bodyLarge),
    bodyMedium: f(t.bodyMedium),
    bodySmall: f(t.bodySmall),
    labelLarge: f(t.labelLarge),
    labelMedium: f(t.labelMedium),
    labelSmall: f(t.labelSmall),
  );
}

/// Kept for older call sites: the same theme whatever the phone's setting.
ThemeData reviewTheme(Brightness _) => glassTheme();

/// One page transition everywhere: fade + 20px rise.
const smoothTransitions = PageTransitionsTheme(builders: {
  TargetPlatform.android: GlassPageTransitionsBuilder(),
  TargetPlatform.iOS: GlassPageTransitionsBuilder(),
});

/// Soft, bouncy scrolling on every list.
class SmoothScroll extends MaterialScrollBehavior {
  const SmoothScroll();
  @override
  ScrollPhysics getScrollPhysics(BuildContext context) => const BouncingScrollPhysics();
}

/// Pushes a screen (the theme is app-wide; kept for existing call sites).
Route<T> reviewRoute<T>(Widget page) => MaterialPageRoute<T>(builder: (_) => page);

bool reduceMotion(BuildContext context) => T.reduceMotion(context);

/// Staggered entrance used across the review screens.
class Appear extends StatelessWidget {
  final Widget child;
  final int index;
  final bool fromRight;
  const Appear({super.key, required this.child, this.index = 0, this.fromRight = false});
  @override
  Widget build(BuildContext context) =>
      fromRight ? Reveal.fromRight(index: index, child: child) : Reveal(index: index, child: child);
}

/// A number that counts up (≤ 600ms).
class CountUp extends StatelessWidget {
  final double value;
  final String Function(double) format;
  final TextStyle? style;
  const CountUp({super.key, required this.value, required this.format, this.style});
  @override
  Widget build(BuildContext context) {
    if (reduceMotion(context)) return Text(format(value), style: style);
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: value),
      duration: const Duration(milliseconds: 600),
      curve: T.enter,
      builder: (_, v, __) => Text(format(v), style: style),
    );
  }
}

/// A bar that fills to [value] (0..1) once, with a soft glow.
class FillBar extends StatelessWidget {
  final double value;
  final Color color;
  final Color? back;
  final double height;
  /// Position in a list: bars fill one after another, 90 ms apart.
  final int order;
  const FillBar({super.key, required this.value, required this.color, this.back, this.height = 8, this.order = 0});
  @override
  Widget build(BuildContext context) {
    Widget bar(double v) => ClipRRect(
          borderRadius: BorderRadius.circular(height),
          child: Stack(children: [
            Container(height: height, color: back ?? T.glassBorder),
            FractionallySizedBox(
              widthFactor: v.clamp(0, 1),
              child: Container(
                height: height,
                decoration: BoxDecoration(
                  color: color,
                  borderRadius: BorderRadius.circular(height),
                  boxShadow: [BoxShadow(color: color.withValues(alpha: 0.5), blurRadius: 8)],
                ),
              ),
            ),
          ]),
        );
    if (reduceMotion(context)) return bar(value);
    final delay = 90 * order.clamp(0, 8);
    final total = T.hero.inMilliseconds + delay;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: value),
      duration: Duration(milliseconds: total),
      curve: Interval(delay / total, 1, curve: T.enter),
      builder: (_, v, __) => bar(v),
    );
  }
}
