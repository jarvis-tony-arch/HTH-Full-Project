import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'app/palette.dart';
import 'providers/analysis_provider.dart';
import 'providers/settings_provider.dart';
import 'providers/tickets_provider.dart';
import 'features/resolve/cases_store.dart';
import 'services/api_service.dart';
import 'screens/splash_screen.dart';
import 'features/reviews/share_listener.dart';
import 'features/reviews/history_store.dart';
import 'features/reviews/settings_sheet.dart';
import 'features/reviews/rtheme.dart';
import 'design/background.dart';
import 'design/motion_gate.dart';
import 'design/perf_log.dart';
import 'features/account/account_store.dart';
import 'features/account/free_checks.dart';
import 'features/reviews/review_api.dart';
import 'features/reviews/watch_runner.dart';
import 'features/reviews/watch_store.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  PerfLog.start();
  await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: Brightness.light,
    systemNavigationBarColor: Pal.nav,
    systemNavigationBarIconBrightness: Brightness.light,
  ));
  await ApiService.load();
  // History first, so a signed-in account can sync into it.
  final history = HistoryStore();
  await history.load();
  final watches = WatchStore();
  await watches.load();
  final account = AccountStore(history, watches);
  await account.load();
  final free = FreeChecks();
  await free.load();
  ReviewApi.identity = () => {
        'X-HTH-Guest': free.installId,
        if (account.token != null) 'Authorization': 'Bearer ${account.token}',
      };
  await initWatching();
  // Keep the daily check scheduled exactly while something is watched.
  watches.addListener(() => scheduleWatchChecks(watches.items.isNotEmpty));
  unawaited(scheduleWatchChecks(watches.items.isNotEmpty));
  runApp(HTHApp(history: history, account: account, watches: watches, free: free));
}

class HTHApp extends StatelessWidget {
  final HistoryStore history;
  final AccountStore account;
  final WatchStore watches;
  final FreeChecks free;
  const HTHApp({super.key, required this.history, required this.account, required this.watches, required this.free});

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => TicketsProvider()),
        ChangeNotifierProvider(create: (_) => AnalysisProvider()),
        ChangeNotifierProvider(create: (_) => SettingsProvider()),
        ChangeNotifierProvider(create: (_) => CasesStore()..load()),
        ChangeNotifierProvider.value(value: history),
        ChangeNotifierProvider.value(value: account),
        ChangeNotifierProvider.value(value: watches),
        ChangeNotifierProvider.value(value: free),
        ChangeNotifierProvider(create: (_) => DemoSettings()..load()),
      ],
      child: ShareListener(child: MaterialApp(
        navigatorKey: appNavigatorKey,
        navigatorObservers: [MotionGate.observer],
        title: 'HTH',
        debugShowCheckedModeBanner: false,
        scrollBehavior: const SmoothScroll(),
        theme: glassTheme(),
        // One animated fluted-glass background behind every screen; screens
        // are transparent and fade over it.
        builder: (context, child) => AnimatedBackground(child: child),
        home: const SplashScreen(),
      )),
    );
  }
}