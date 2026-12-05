import 'package:flutter/material.dart';

/// HTH Design System — Color Palette
/// Navy primary, coral accents, cream highlights.
/// Semantic colors for urgency, sentiment, and confidence.
class AppColors {
  AppColors._();

  // ─── Brand Colors ───────────────────────────────────────
  static const Color primaryNavy = Color(0xFF121B45);
  static const Color primaryIndigo = Color(0x24FFFFFF);
  static const Color primaryBlue = Color(0xFFFF6B57);
  static const Color accentTeal = Color(0xFFFF6B57);
  static const Color accentCyan = Color(0xFFFF8A77);
  static const Color accentMint = Color(0xFFF6B09E);

  // ─── Gradient Definitions ──────────────────────────────
  static const LinearGradient primaryGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [primaryIndigo, primaryBlue],
  );

  static const LinearGradient heroGradient = LinearGradient(
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
    colors: [primaryNavy, Color(0xFF0B1230)],
  );

  static const LinearGradient accentGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [accentTeal, accentMint],
  );

  static const LinearGradient splashGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xFF0B1230), Color(0xFF121B45), Color(0x24FFFFFF)],
  );

  // ─── Urgency Colors ────────────────────────────────────
  static const Color urgencyLow = Color(0xFF5ED39A);
  static const Color urgencyMedium = Color(0xFFF5BE5B);
  static const Color urgencyHigh = Color(0xFFFF8A77);
  static const Color urgencyCritical = Color(0xFFFF7B8A);

  static const Color urgencyLowBg = Color(0x1A5ED39A);
  static const Color urgencyMediumBg = Color(0x1AF5BE5B);
  static const Color urgencyHighBg = Color(0x1AFF8A77);
  static const Color urgencyCriticalBg = Color(0x1AFF7B8A);

  static Color getUrgencyColor(String urgency) {
    switch (urgency.toUpperCase()) {
      case 'LOW':
        return urgencyLow;
      case 'MEDIUM':
        return urgencyMedium;
      case 'HIGH':
        return urgencyHigh;
      case 'CRITICAL':
        return urgencyCritical;
      default:
        return urgencyMedium;
    }
  }

  static Color getUrgencyBgColor(String urgency) {
    switch (urgency.toUpperCase()) {
      case 'LOW':
        return urgencyLowBg;
      case 'MEDIUM':
        return urgencyMediumBg;
      case 'HIGH':
        return urgencyHighBg;
      case 'CRITICAL':
        return urgencyCriticalBg;
      default:
        return urgencyMediumBg;
    }
  }

  // ─── Sentiment Colors ──────────────────────────────────
  static const Color sentimentPositive = Color(0xFF5ED39A);
  static const Color sentimentNeutral = Color(0xFFA9AFC4);
  static const Color sentimentNegative = Color(0xFFFF8A77);
  static const Color sentimentFrustrated = Color(0xFFFF7B8A);

  static Color getSentimentColor(String sentiment) {
    switch (sentiment.toUpperCase()) {
      case 'POSITIVE':
        return sentimentPositive;
      case 'NEUTRAL':
        return sentimentNeutral;
      case 'NEGATIVE':
        return sentimentNegative;
      case 'FRUSTRATED':
        return sentimentFrustrated;
      default:
        return sentimentNeutral;
    }
  }

  // ─── Confidence Meter Colors ───────────────────────────
  static const Color confidenceLow = Color(0xFFFF7B8A);
  static const Color confidenceMid = Color(0xFFF5BE5B);
  static const Color confidenceHigh = Color(0xFF5ED39A);

  static Color getConfidenceColor(double confidence) {
    if (confidence < 0.5) return confidenceLow;
    if (confidence < 0.75) return confidenceMid;
    return confidenceHigh;
  }

  // ─── Surface Colors (Light) ────────────────────────────
  static const Color surfaceLight = Color(0xFFFFF8EC);
  static const Color surfaceWhite = Color(0xFFFFFFFF);
  static const Color surfaceCard = Color(0xFFFFFFFF);
  static const Color surfaceElevated = Color(0xFFF1F3F5);
  static const Color borderLight = Color(0xFFE9ECEF);
  static const Color dividerLight = Color(0xFFDEE2E6);

  // ─── Surface Colors (Dark) ─────────────────────────────
  static const Color surfaceDark = Color(0xFF0B1230);
  static const Color surfaceDarkCard = Color(0x14FFFFFF);
  static const Color surfaceDarkElevated = Color(0x24FFFFFF);
  static const Color borderDark = Color(0x24FFFFFF);
  static const Color dividerDark = Color(0x1FFFFFFF);

  // ─── Text Colors ───────────────────────────────────────
  static const Color textPrimaryLight = Color(0xFF212529);
  static const Color textSecondaryLight = Color(0xFF6C757D);
  static const Color textTertiaryLight = Color(0xFFA9AFC4);

  static const Color textPrimaryDark = Color(0xFFFFF8EC);
  static const Color textSecondaryDark = Color(0xFFA9AFC4);
  static const Color textTertiaryDark = Color(0xFF6C757D);

  // ─── Status Colors ─────────────────────────────────────
  static const Color success = Color(0xFF5ED39A);
  static const Color warning = Color(0xFFF5BE5B);
  static const Color error = Color(0xFFFF7B8A);
  static const Color info = Color(0xFF9DB7E0);

  // ─── Department Colors ─────────────────────────────────
  static const Map<String, Color> departmentColors = {
    'billing': Color(0xFF845EF7),
    'payments': Color(0xFF845EF7),
    'technical': Color(0xFF9DB7E0),
    'logistics': Color(0xFFFF8A77),
    'shipping': Color(0xFFFF8A77),
    'account': Color(0xFF20C997),
    'general': Color(0xFFA9AFC4),
    'security': Color(0xFFFF7B8A),
    'product': Color(0xFF5C7CFA),
    'refund': Color(0xFFF06595),
  };

  static Color getDepartmentColor(String department) {
    final key = department.toLowerCase().replaceAll(' ', '_');
    return departmentColors[key] ?? accentTeal;
  }

  // ─── XAI Highlight Colors ─────────────────────────────
  static const Color xaiLowImportance = Color(0x33FF6B57);
  static const Color xaiMedImportance = Color(0x66FF6B57);
  static const Color xaiHighImportance = Color(0xCCFF6B57);
  static const Color xaiMaxImportance = Color(0xFFFF6B57);

  static Color getImportanceColor(double score) {
    // score 0.0 → 1.0
    if (score < 0.25) return xaiLowImportance;
    if (score < 0.5) return xaiMedImportance;
    if (score < 0.75) return xaiHighImportance;
    return xaiMaxImportance;
  }
}
