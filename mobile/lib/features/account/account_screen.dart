import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../design/glass.dart';
import '../../design/tokens.dart';
import 'account_store.dart';

/// Sign in / create account, or (when signed in) the account itself.
class AccountScreen extends StatelessWidget {
  final bool startWithSignUp;
  const AccountScreen({super.key, this.startWithSignUp = false});

  @override
  Widget build(BuildContext context) {
    final store = context.watch<AccountStore>();
    return Scaffold(
      appBar: AppBar(title: Text(store.signedIn ? 'Your account' : 'Account')),
      body: SafeArea(
        top: false,
        child: AnimatedSwitcher(
          duration: T.reduceMotion(context) ? Duration.zero : T.transition,
          switchInCurve: T.enter,
          child: store.signedIn
              ? _SignedIn(key: const ValueKey('in'), account: store.account!)
              : _SignInForm(key: const ValueKey('out'), signUp: startWithSignUp),
        ),
      ),
    );
  }
}

class _SignInForm extends StatefulWidget {
  final bool signUp;
  const _SignInForm({super.key, required this.signUp});
  @override
  State<_SignInForm> createState() => _SignInFormState();
}

class _SignInFormState extends State<_SignInForm> {
  late bool _signUp = widget.signUp;
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _hide = true;
  String? _problem;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    final store = context.read<AccountStore>();
    final email = _email.text.trim(), pw = _password.text;
    String? p;
    if (_signUp && _name.text.trim().isEmpty) {
      p = 'Please enter your name';
    } else if (!email.contains('@') || !email.contains('.')) {
      p = 'Please enter a valid email address';
    } else if (pw.length < 8) {
      p = _signUp ? 'Password needs at least 8 characters' : 'Please enter your password';
    }
    if (p == null) {
      p = _signUp ? await store.signUp(_name.text, email, pw) : await store.logIn(email, pw);
    }
    if (!mounted) return;
    setState(() => _problem = p);
    if (p == null) {
      _password.clear();
      ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(_signUp ? 'Account created. Your checks are saved to it.' : 'Signed in. Your checks are synced.')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final busy = context.watch<AccountStore>().busy;
    var i = 0;
    return ListView(padding: const EdgeInsets.fromLTRB(T.gutter, T.s2, T.gutter, T.s4), children: [
      Reveal(
        index: i++,
        child: Text(_signUp ? 'Create your\naccount.' : 'Welcome\nback.',
            style: t.displaySmall?.copyWith(fontSize: T.heroSize(context) * 0.85)),
      ),
      const SizedBox(height: 12),
      Reveal(
        index: i++,
        child: Text(
          _signUp
              ? 'Save every product you check and see them on any phone you sign in on.'
              : 'Sign in to see the products you checked, on any phone.',
          style: t.bodyLarge,
        ),
      ),
      const SizedBox(height: T.s3),
      Reveal(
        index: i++,
        child: _Switch(
          signUp: _signUp,
          onChanged: (v) => setState(() {
            _signUp = v;
            _problem = null;
          }),
        ),
      ),
      const SizedBox(height: T.s2),
      Reveal.fromRight(
        index: i++,
        child: GlassCard(
          blur: true,
          child: AutofillGroup(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              AnimatedSize(
                duration: T.transition,
                curve: T.enter,
                child: _signUp
                    ? Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: TextField(
                          controller: _name,
                          textCapitalization: TextCapitalization.words,
                          textInputAction: TextInputAction.next,
                          autofillHints: const [AutofillHints.name],
                          style: const TextStyle(color: T.cream50),
                          decoration: const InputDecoration(hintText: 'Your name', prefixIcon: Icon(Icons.person_outline_rounded)),
                        ),
                      )
                    : const SizedBox(width: double.infinity),
              ),
              TextField(
                controller: _email,
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.email],
                style: const TextStyle(color: T.cream50),
                decoration: const InputDecoration(hintText: 'Email', prefixIcon: Icon(Icons.mail_outline_rounded)),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _password,
                obscureText: _hide,
                textInputAction: TextInputAction.done,
                onSubmitted: (_) => busy ? null : _submit(),
                autofillHints: [_signUp ? AutofillHints.newPassword : AutofillHints.password],
                style: const TextStyle(color: T.cream50),
                decoration: InputDecoration(
                  hintText: _signUp ? 'Password (8+ characters)' : 'Password',
                  prefixIcon: const Icon(Icons.lock_outline_rounded),
                  suffixIcon: IconButton(
                    tooltip: _hide ? 'Show password' : 'Hide password',
                    icon: Icon(_hide ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                    onPressed: () => setState(() => _hide = !_hide),
                  ),
                ),
              ),
              if (_problem != null) ...[
                const SizedBox(height: 12),
                Row(children: [
                  const Icon(Icons.error_outline_rounded, color: T.coral400, size: 18),
                  const SizedBox(width: 8),
                  Expanded(child: Text(_problem!, style: const TextStyle(color: T.coral400, fontWeight: FontWeight.w600))),
                ]),
              ],
              const SizedBox(height: T.s2),
              busy
                  ? const SizedBox(height: 52, child: Center(child: CircularProgressIndicator()))
                  : PillButton(_signUp ? 'Create account' : 'Sign in', icon: Icons.arrow_forward_rounded, expand: true, onPressed: _submit),
            ]),
          ),
        ),
      ),
      const SizedBox(height: T.s2),
      Reveal(
        index: i++,
        child: const Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(Icons.shield_outlined, color: T.label, size: 16),
          SizedBox(width: 8),
          Expanded(
            child: Text(
              "Your password goes only to HTH's server, where it's stored as a salted hash, never as the password itself.",
              style: TextStyle(color: T.label, fontSize: 12.5, height: 1.4),
            ),
          ),
        ]),
      ),
    ]);
  }
}

/// "Sign in | Create account" pill switch with a sliding highlight.
class _Switch extends StatelessWidget {
  final bool signUp;
  final ValueChanged<bool> onChanged;
  const _Switch({required this.signUp, required this.onChanged});
  @override
  Widget build(BuildContext context) {
    return Container(
      height: 52,
      padding: const EdgeInsets.all(5),
      decoration: BoxDecoration(
        color: T.glass,
        borderRadius: BorderRadius.circular(T.rPill),
        border: Border.all(color: T.glassBorder),
      ),
      child: LayoutBuilder(builder: (context, box) {
        final w = box.maxWidth / 2;
        return Stack(children: [
          AnimatedPositioned(
            duration: T.reduceMotion(context) ? Duration.zero : T.transition,
            curve: T.enter,
            left: signUp ? w : 0,
            top: 0,
            bottom: 0,
            width: w,
            child: Container(decoration: BoxDecoration(color: T.glassRaised, borderRadius: BorderRadius.circular(T.rPill))),
          ),
          Row(children: [
            for (final (label, v) in [('Sign in', false), ('Create account', true)])
              Expanded(
                child: Semantics(
                  button: true,
                  selected: signUp == v,
                  child: InkWell(
                    borderRadius: BorderRadius.circular(T.rPill),
                    onTap: () => onChanged(v),
                    child: Center(
                      child: Text(label,
                          style: TextStyle(
                            color: signUp == v ? T.cream50 : T.label,
                            fontWeight: signUp == v ? FontWeight.w700 : FontWeight.w600,
                          )),
                    ),
                  ),
                ),
              ),
          ]),
        ]);
      }),
    );
  }
}

class _SignedIn extends StatelessWidget {
  final Account account;
  const _SignedIn({super.key, required this.account});

  Future<void> _delete(BuildContext context) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('Delete your account?'),
        content: const Text('This deletes your account and every check saved in it. It can\'t be undone.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('Keep account')),
          TextButton(
            onPressed: () => Navigator.pop(d, true),
            style: TextButton.styleFrom(foregroundColor: T.coral400),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    final problem = await context.read<AccountStore>().deleteAccount();
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(problem ?? 'Account deleted')));
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final store = context.read<AccountStore>();
    final initial = account.name.trim().isEmpty ? '?' : account.name.trim()[0].toUpperCase();
    var i = 0;
    return ListView(padding: const EdgeInsets.fromLTRB(T.gutter, T.s2, T.gutter, T.s4), children: [
      Reveal(
        index: i++,
        child: Row(children: [
          Container(
            width: 64,
            height: 64,
            alignment: Alignment.center,
            decoration: BoxDecoration(color: T.cream50, shape: BoxShape.circle, boxShadow: T.glow(0.6)),
            child: Text(initial, style: const TextStyle(color: T.navy950, fontSize: 28, fontWeight: FontWeight.w700)),
          ),
          const SizedBox(width: T.s2),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(account.name, style: t.headlineSmall),
              const SizedBox(height: 2),
              Text(account.email, style: t.bodyMedium),
            ]),
          ),
        ]),
      ),
      const SizedBox(height: T.s3),
      Reveal.fromRight(
        index: i++,
        child: GlassCard(
          blur: true,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Row(children: [
              Icon(Icons.cloud_done_outlined, color: T.coral400),
              SizedBox(width: 10),
              Expanded(child: Text('Your checks are saved', style: TextStyle(color: T.cream50, fontWeight: FontWeight.w700, fontSize: 16))),
            ]),
            const SizedBox(height: 8),
            Text('Every product you check is saved to your account and appears on any phone you sign in on.',
                style: t.bodyMedium),
            const SizedBox(height: T.s2),
            Wrap(spacing: 8, runSpacing: 8, children: [
              PillButton.secondary('Sync now', icon: Icons.sync_rounded, onPressed: () async {
                await store.sync();
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('History synced')));
                }
              }),
              PillButton.secondary('Sign out', icon: Icons.logout_rounded, onPressed: () async {
                await store.signOut();
                if (context.mounted) {
                  ScaffoldMessenger.of(context)
                      .showSnackBar(const SnackBar(content: Text('Signed out. Your checks stay saved in your account.')));
                }
              }),
            ]),
          ]),
        ),
      ),
      const SizedBox(height: T.s3),
      Reveal(
        index: i++,
        child: Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            onPressed: () => _delete(context),
            icon: const Icon(Icons.delete_outline_rounded),
            label: const Text('Delete account'),
            style: TextButton.styleFrom(foregroundColor: T.coral400),
          ),
        ),
      ),
    ]);
  }
}
