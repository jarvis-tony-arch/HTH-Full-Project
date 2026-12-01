package com.hth.hth_support

import android.content.Intent
import android.os.Bundle
import io.flutter.embedding.android.FlutterActivity

class MainActivity : FlutterActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        keepSharedTextOnly(intent)
        super.onCreate(savedInstanceState)
    }

    override fun onNewIntent(intent: Intent) {
        keepSharedTextOnly(intent)
        super.onNewIntent(intent)
    }

    /**
     * Some shops (e.g. AJIO) share the product photo together with the
     * product link. The share plugin keeps only the photo and drops the
     * text, so when a share carries text we drop the photo instead: HTH
     * only needs the link.
     */
    private fun keepSharedTextOnly(intent: Intent?) {
        if (intent?.action != Intent.ACTION_SEND) return
        val text = intent.getStringExtra(Intent.EXTRA_TEXT) ?: intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
        if (text.isNullOrBlank() || intent.type == "text/plain") return
        intent.removeExtra(Intent.EXTRA_STREAM)
        intent.setDataAndType(null, "text/plain")
        intent.putExtra(Intent.EXTRA_TEXT, text)
    }
}
