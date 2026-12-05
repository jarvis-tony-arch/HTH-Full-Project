import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'tokens.dart';

/// Haptics, used sparingly: a light tick for taps that change something on
/// screen (tabs, chips, buttons), a firmer tap for confirmations (watching
/// started, picture shared, check continues in the background).
class Haptic {
  Haptic._();
  static void tap() => HapticFeedback.selectionClick();
  static void confirm() => HapticFeedback.lightImpact();
}

/// A small illustration for empty and error states, in the app's glass style:
/// soft rings, a coral icon chip, a few floating dots.
class GlassArt extends StatelessWidget {
  final IconData icon;
  final double size;
  const GlassArt(this.icon, {super.key, this.size = 132});

  @override
  Widget build(BuildContext context) {
    final s = size;
    Widget ring(double f, Color c) => Container(
          width: s * f,
          height: s * f,
          decoration: BoxDecoration(shape: BoxShape.circle, color: c, border: Border.all(color: T.glassBorder)),
        );
    Widget dot(double x, double y, double d, Color c) =>
        Positioned(left: s * x, top: s * y, child: Container(width: d, height: d, decoration: BoxDecoration(color: c, shape: BoxShape.circle)));
    return ExcludeSemantics(
      child: SizedBox.square(
        dimension: s,
        child: Stack(alignment: Alignment.center, children: [
          ring(1, const Color(0x0AFFFFFF)),
          ring(0.72, const Color(0x12FFFFFF)),
          Container(
            width: s * 0.42,
            height: s * 0.42,
            decoration: BoxDecoration(
              color: T.coralSoft,
              borderRadius: BorderRadius.circular(s * 0.14),
              border: Border.all(color: const Color(0x55FF8A77)),
              boxShadow: T.glow(0.6),
            ),
            child: Icon(icon, color: T.coral400, size: s * 0.2),
          ),
          dot(0.12, 0.2, 7, T.coral400),
          dot(0.82, 0.14, 5, T.cream200),
          dot(0.86, 0.74, 8, const Color(0x66FF8A77)),
          dot(0.16, 0.8, 4, T.cream200),
        ]),
      ),
    );
  }
}
