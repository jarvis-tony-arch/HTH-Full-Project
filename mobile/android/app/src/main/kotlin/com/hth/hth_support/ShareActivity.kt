package com.hth.hth_support

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/**
 * Invisible receiver for "Share -> HTH". It takes the shared text (the
 * product link) and hands it to MainActivity, then closes.
 *
 * Why not receive shares in MainActivity directly: when Android has shut
 * HTH down in the background, it re-creates the old screen and either drops
 * the new share or replays an old one. Forwarding with a unique address
 * makes Android always deliver the new share.
 */
class ShareActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val text = sharedText(intent)
        if (!text.isNullOrBlank()) {
            startActivity(
                Intent(this, MainActivity::class.java)
                    .setAction(MainActivity.ACTION_SHARE)
                    .setData(Uri.parse("hth://share/" + System.nanoTime()))
                    .putExtra(Intent.EXTRA_TEXT, text)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            )
        }
        finish()
    }

    /** Only the text matters (the link); a product photo shared with it is ignored. */
    private fun sharedText(intent: Intent?): String? {
        if (intent?.action != Intent.ACTION_SEND) return null
        return intent.getStringExtra(Intent.EXTRA_TEXT)
            ?: intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
    }
}
