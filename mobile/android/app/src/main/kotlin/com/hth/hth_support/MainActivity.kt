package com.hth.hth_support

import android.content.Intent
import android.os.Bundle
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    companion object {
        const val ACTION_SHARE = "com.hth.hth_support.SHARE"

        /** The latest shared link, kept until the app takes it. */
        @Volatile
        var pendingShare: String? = null
    }

    private var channel: MethodChannel? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        // After Android re-creates HTH, the old intent is replayed: ignore it
        // then, so an old product doesn't open again.
        if (savedInstanceState == null) remember(intent)
        super.onCreate(savedInstanceState)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (remember(intent)) channel?.invokeMethod("shared", null)
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        channel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "hth/share").also {
            it.setMethodCallHandler { call, result ->
                if (call.method == "take") {
                    result.success(pendingShare)
                    pendingShare = null
                } else {
                    result.notImplemented()
                }
            }
        }
    }

    private fun remember(intent: Intent?): Boolean {
        if (intent?.action != ACTION_SHARE) return false
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)
        if (text.isNullOrBlank()) return false
        pendingShare = text
        return true
    }
}
