import 'package:flutter/material.dart';

import '../design/tokens.dart';
import '../features/reviews/rtheme.dart' show glassTheme;

/// Colours for the "get help" flow, mapped onto the shared design tokens:
/// cream text on the navy glass canvas, coral as the one accent.
class AppColors {
  AppColors._();
  static const brand = T.coral500;
  static const brandDark = T.coral400;
  static const bg = T.navy900;
  static const card = T.glass;
  static const ink = T.cream50;
  static const muted = T.cream200;
  static const line = T.glassBorder;

  // Section accents
  static const shopping = T.coral500;
  static const shoppingSoft = T.coralSoft;
  static const travel = Color(0xFF9DB2FF); // slate-blue, readable on navy
  static const travelSoft = Color(0x299DB2FF);

  // Status
  static const good = T.good;
  static const goodSoft = Color(0x295ED39A);
  static const warn = T.caution;
  static const warnSoft = Color(0x29F5BE5B);
  static const urgent = T.bad;
  static const urgentSoft = Color(0x29FF7B8A);

  static Color accent(String? section) => section == 'travel' ? travel : shopping;
  static Color accentSoft(String? section) => section == 'travel' ? travelSoft : shoppingSoft;
}

class AppTheme {
  AppTheme._();
  static const radius = T.rCard;

  /// The app's one theme (name kept for existing call sites).
  static ThemeData get light => glassTheme();

  static Route<R> route<R>(Widget page) => MaterialPageRoute<R>(builder: (_) => page);

  /// True when the user asked the system to reduce motion.
  static bool reduceMotion(BuildContext context) => T.reduceMotion(context);
}
