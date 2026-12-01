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
import 'features/account/account_store.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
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
  final account = AccountStore(history);
  await account.load();
  runApp(HTHApp(history: history, account: account));
}

class HTHApp extends StatelessWidget {
  final HistoryStore history;
  final AccountStore account;
  const HTHApp({super.key, required this.history, required this.account});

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
        ChangeNotifierProvider(create: (_) => DemoSettings()..load()),
      ],
      child: ShareListener(child: MaterialApp(
        navigatorKey: appNavigatorKey,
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