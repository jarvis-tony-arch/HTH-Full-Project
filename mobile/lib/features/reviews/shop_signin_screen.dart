import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../../design/tokens.dart';
import 'collector.dart' show fillUrl;
import 'link_parser.dart';
import 'page_reader.dart' show desktopUserAgent;
import 'selectors.dart';

/// Optional: the user signs in to a shop (e.g. Amazon) inside HTH, so later
/// checks can read the shop's full review pages. HTH only shows the shop's
/// own page; it never types, reads or stores the password. The sign-in is
/// remembered the way a browser remembers it. Pops `true` once the shop
/// shows its review page instead of a sign-in page.
class ShopSignInScreen extends StatefulWidget {
  final ProductLink link;
  const ShopSignInScreen({super.key, required this.link});
  @override
  State<ShopSignInScreen> createState() => _ShopSignInScreenState();
}

class _ShopSignInScreenState extends State<ShopSignInScreen> {
  WebViewController? _web;
  List<String> _blocked = const [];
  bool _done = false;
  int _progress = 0;

  @override
  void initState() {
    super.initState();
    _start();
  }

  Future<void> _start() async {
    final cfg = (await SelectorConfig.load()).platform(widget.link.platform.name) ?? const {};
    _blocked = (((cfg['blocked'] as Map?)?['url_contains'] as List?) ?? const ['/signin', '/login']).cast<String>();
    final url = fillUrl((cfg['reviews_url'] ?? cfg['product_url'] ?? widget.link.canonical.toString()) as String, widget.link);
    final web = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setUserAgent(desktopUserAgent)
      ..setNavigationDelegate(NavigationDelegate(
        onProgress: (p) {
          if (mounted) setState(() => _progress = p);
        },
        onPageFinished: _check,
      ))
      ..loadRequest(Uri.parse(url));
    if (mounted) setState(() => _web = web);
  }

  /// Once a page that isn't a sign-in page has loaded, the user is in.
  void _check(String url) {
    if (_done || !mounted) return;
    if (_blocked.any(url.contains)) return;
    _done = true;
    Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final shop = widget.link.platform.label;
    return Scaffold(
      backgroundColor: T.navy900,
      appBar: AppBar(title: Text('Sign in to $shop')),
      body: Column(children: [
        Container(
          width: double.infinity,
          color: T.navy700,
          padding: const EdgeInsets.fromLTRB(T.gutter, 12, T.gutter, 12),
          child: Row(children: [
            const Icon(Icons.lock_outline_rounded, color: T.cream200, size: 20),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                "Sign in on $shop's own page. HTH never sees your password; it just stays signed in, "
                'like a browser, so future checks can read all reviews.',
                style: const TextStyle(color: T.cream50, fontSize: 13.5, height: 1.4),
              ),
            ),
          ]),
        ),
        if (_progress < 100) LinearProgressIndicator(value: _progress / 100, minHeight: 2),
        Expanded(
          child: _web == null
              ? const Center(child: CircularProgressIndicator())
              : ColoredBox(color: Colors.white, child: WebViewWidget(controller: _web!)),
        ),
      ]),
    );
  }
}
