import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../design/glass.dart';
import '../../design/logo.dart';
import '../../design/tokens.dart';
import '../../design/motion_gate.dart';
import '../../screens/splash_screen.dart' show openTriageMode;
import '../resolve/cases_screen.dart';
import '../resolve/cases_store.dart';
import '../resolve/home_screen.dart';
import '../reviews/review_home.dart';
import '../reviews/rtheme.dart';
import '../reviews/settings_sheet.dart';
import '../account/account_screen.dart';
import '../account/account_store.dart';
import '../intro/first_run.dart';

/// Home: top bar, three tabs (Check · History · Get help) and the floating
/// glass bottom bar. Tabs keep their state; switching cross-fades.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  /// Current tab; any screen can switch it (e.g. "See all" → History).
  static final tab = ValueNotifier<int>(0);

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  static const _items = [
    NavItem(Icons.fact_check_rounded, 'Check'),
    NavItem(Icons.history_rounded, 'History'),
    NavItem(Icons.support_agent_rounded, 'Get help'),
  ];

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.paddingOf(context).bottom;
    return ValueListenableBuilder<int>(
      valueListenable: HomeShell.tab,
      builder: (context, index, _) => PopScope(
        canPop: index == 0,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) HomeShell.tab.value = 0;
        },
        child: Scaffold(
          backgroundColor: Colors.transparent,
          body: Stack(children: [
            SafeArea(
              bottom: false,
              child: Column(children: [
                const Reveal.drop(child: _TopBar()),
                Expanded(
                  child: Stack(children: [
                    for (var i = 0; i < 3; i++) _TabLayer(active: i == index, child: _page(i)),
                  ]),
                ),
              ]),
            ),
            Positioned(
              left: T.gutter,
              right: T.gutter,
              bottom: 12 + bottom,
              child: Reveal(
                index: 2,
                from: const Offset(0, 24),
                child: NavPill(items: _items, index: index, onSelect: (i) => HomeShell.tab.value = i),
              ),
            ),
          ]),
        ),
      ),
    );
  }

  Widget _page(int i) => switch (i) {
        0 => const ReviewHome(),
        1 => const HistoryTab(),
        _ => const ResolveHomeScreen(embedded: true),
      };
}

/// Keeps a tab alive but hidden; the active one fades and rises in.
class _TabLayer extends StatelessWidget {
  final bool active;
  final Widget child;
  const _TabLayer({required this.active, required this.child});
  @override
  Widget build(BuildContext context) {
    final reduce = T.reduceMotion(context);
    // The fade itself must keep ticking; only the hidden tab's contents pause.
    return IgnorePointer(
      ignoring: !active,
      child: AnimatedOpacity(
        opacity: active ? 1 : 0,
        duration: reduce ? const Duration(milliseconds: 150) : const Duration(milliseconds: 320),
        curve: T.enter,
        child: AnimatedSlide(
          offset: active || reduce ? Offset.zero : const Offset(0, 0.02),
          duration: const Duration(milliseconds: 320),
          curve: T.enter,
          child: TickerMode(
            enabled: active,
            child: ExcludeSemantics(excluding: !active, child: child),
          ),
        ),
      ),
    );
  }
}

class _TopBar extends StatelessWidget {
  const _TopBar();
  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(T.gutter, 10, 12, 6),
      child: Row(children: [
        const LogoLockup(),
        const Spacer(),
        Builder(builder: (context) {
          final acc = context.watch<AccountStore>();
          final name = acc.account?.name.trim() ?? '';
          return _RoundButton(
            tooltip: acc.signedIn ? 'Your account' : 'Sign in',
            icon: Icons.person_outline_rounded,
            letter: acc.signedIn && name.isNotEmpty ? name[0].toUpperCase() : null,
            cream: true,
            onTap: () => Navigator.of(context).push(reviewRoute(const AccountScreen())),
          );
        }),
        const SizedBox(width: 8),
        _RoundButton(tooltip: 'Menu', icon: Icons.menu_rounded, onTap: () => _showMenu(context)),
      ]),
    );
  }

  void _showMenu(BuildContext context) {
    final hasCases = context.read<CasesStore>().all.isNotEmpty;
    showModalBottomSheet(
      context: context,
      builder: (sheet) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(T.gutter, 0, T.gutter, T.s2),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (hasCases)
              _MenuRow(Icons.folder_open_rounded, 'My cases', 'Problems you asked for help with', () {
                Navigator.pop(sheet);
                Navigator.of(context).push(reviewRoute(const CasesScreen()));
              }),
            _MenuRow(Icons.person_outline_rounded, 'Account', 'Sign in to save your checks', () {
              Navigator.pop(sheet);
              Navigator.of(context).push(reviewRoute(const AccountScreen()));
            }),
            if (FirstRun.enabled)
              _MenuRow(Icons.help_outline_rounded, 'How HTH works', 'See the intro again', () {
                Navigator.pop(sheet);
                showIntro(context);
              }),
            _MenuRow(Icons.tune_rounded, 'Settings', 'Demo mode, server, history', () {
              Navigator.pop(sheet);
              showSettingsSheet(context);
            }),
            Builder(
              builder: (row) => _MenuRow(Icons.business_center_rounded, 'Company triage mode', 'For support teams', () {
                // The reveal grows from this row; the sheet slides away under it.
                final origin = globalCenterOf(row);
                Navigator.pop(sheet);
                openTriageMode(context, origin: origin);
              }),
            ),
          ]),
        ),
      ),
    );
  }
}

class _MenuRow extends StatelessWidget {
  final IconData icon;
  final String title, subtitle;
  final VoidCallback onTap;
  const _MenuRow(this.icon, this.title, this.subtitle, this.onTap);
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: T.s1),
        child: GlassCard(
          onTap: onTap,
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
          child: Row(children: [
            Icon(icon, color: T.cream200),
            const SizedBox(width: 14),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: const TextStyle(color: T.cream50, fontWeight: FontWeight.w700, fontSize: 15.5)),
                Text(subtitle, style: const TextStyle(color: T.label, fontSize: 13)),
              ]),
            ),
            const Icon(Icons.chevron_right_rounded, color: T.label),
          ]),
        ),
      );
}

/// 48px circular button: cream (primary action) or glass.
class _RoundButton extends StatelessWidget {
  final String tooltip;
  final IconData icon;
  final String? letter; // shown instead of the icon (account initial)
  final bool cream;
  final VoidCallback onTap;
  const _RoundButton({required this.tooltip, required this.icon, required this.onTap, this.cream = false, this.letter});
  @override
  Widget build(BuildContext context) => Tooltip(
        message: tooltip,
        child: Semantics(
          button: true,
          label: tooltip,
          excludeSemantics: true,
          child: PressScale(
            child: Material(
              color: cream ? T.cream50 : T.glass,
              shape: CircleBorder(side: cream ? BorderSide.none : const BorderSide(color: T.glassBorder)),
              child: InkWell(
                customBorder: const CircleBorder(),
                onTap: onTap,
                child: SizedBox(
                  width: 46,
                  height: 46,
                  child: letter != null
                      ? Center(
                          child: Text(letter!,
                              style: TextStyle(color: cream ? T.navy950 : T.cream50, fontSize: 20, fontWeight: FontWeight.w700)),
                        )
                      : Icon(icon, size: 21, color: cream ? T.navy950 : T.cream50),
                ),
              ),
            ),
          ),
        ),
      );
}
