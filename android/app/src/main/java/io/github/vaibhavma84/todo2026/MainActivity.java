package io.github.vaibhavma84.todo2026;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.core.content.FileProvider;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;

/**
 * To-do 2026 for Android: the web app, carried inside the APK so it works with no internet,
 * shown in a WebView. The app adds what a WebView lacks: choosing files and taking photos,
 * saving files to Downloads, sharing, voice dictation (Android's own speech recognition,
 * which works offline when the offline speech is downloaded), reading the text in a photo
 * (ML Kit, on the phone, no internet) and the Back button.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/assets/www/index.html";
    private static final int REQ_FILE = 1;
    private static final int REQ_MIC = 2;
    private static final int REQ_SCAN = 3;
    private static final int REQ_SCAN_MANY = 4;
    private static final int REQ_NOTIFY = 5;
    private String openOnLoad = null;

    private WebView web;
    private WebViewAssetLoader assets;
    private ValueCallback<Uri[]> fileCallback;
    private Uri cameraUri;
    private Uri scanUri;
    private SpeechRecognizer speech;
    private String speechLang = "";

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        assets = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assets.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                return chooseFile(callback, params);
            }
        });

        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        openOnLoad = getIntent().getStringExtra("open");
        if (saved != null) web.restoreState(saved);
        else web.loadUrl(START);
    }

    // A tap on a notification: open that to-do or screen.
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String open = intent.getStringExtra("open");
        if (open != null && !open.isEmpty()) openInPage(open);
    }

    private void openInPage(String open) {
        String js = "window.__open && window.__open(" + JSONObject.quote(open) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        // The page closes an open sheet, or goes back a screen, through its own history.
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (speech != null) speech.destroy();
        super.onDestroy();
    }

    // ---- Choosing files, and taking photos with the camera ----

    private boolean chooseFile(ValueCallback<Uri[]> callback, WebChromeClient.FileChooserParams params) {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        fileCallback = callback;
        cameraUri = null;
        String[] types = params.getAcceptTypes();
        boolean image = types != null && types.length > 0 && types[0] != null && types[0].startsWith("image");

        Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
        pick.addCategory(Intent.CATEGORY_OPENABLE);
        pick.setType(image ? "image/*" : "*/*");
        if (params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) {
            pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        }
        Intent chooser = Intent.createChooser(pick, image ? "Add photo" : "Choose a file");
        if (image) {
            try {
                File dir = new File(getCacheDir(), "camera");
                dir.mkdirs();
                File f = new File(dir, "photo-" + System.currentTimeMillis() + ".jpg");
                cameraUri = FileProvider.getUriForFile(this, getPackageName() + ".files", f);
                Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                cam.putExtra(MediaStore.EXTRA_OUTPUT, cameraUri);
                cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] { cam });
            } catch (Exception e) {
                cameraUri = null;
            }
        }
        try {
            startActivityForResult(chooser, REQ_FILE);
            return true;
        } catch (ActivityNotFoundException e) {
            fileCallback = null;
            return false;
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == REQ_SCAN) { scanDone(result, data); return; }
        if (request == REQ_SCAN_MANY) { scanManyDone(result, data); return; }
        if (request != REQ_FILE || fileCallback == null) return;
        Uri[] picked = null;
        if (result == RESULT_OK) {
            ClipData clip = data != null ? data.getClipData() : null;
            if (clip != null && clip.getItemCount() > 0) {
                ArrayList<Uri> list = new ArrayList<>();
                for (int i = 0; i < clip.getItemCount(); i++) list.add(clip.getItemAt(i).getUri());
                picked = list.toArray(new Uri[0]);
            } else if (data != null && data.getData() != null) {
                picked = new Uri[] { data.getData() };
            } else if (cameraUri != null) {
                picked = new Uri[] { cameraUri };
            }
        }
        fileCallback.onReceiveValue(picked);
        fileCallback = null;
        cameraUri = null;
    }

    // ---- Reading the text in a photo (a permit, a Statement of Facts) ----

    private void startScan() {
        Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
        try {
            File dir = new File(getCacheDir(), "camera");
            dir.mkdirs();
            File f = new File(dir, "scan-" + System.currentTimeMillis() + ".jpg");
            scanUri = FileProvider.getUriForFile(this, getPackageName() + ".files", f);
            cam.putExtra(MediaStore.EXTRA_OUTPUT, scanUri);
            cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(cam, REQ_SCAN);
        } catch (Exception e) {
            // No camera app: choose a photo instead.
            scanUri = null;
            Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
            pick.addCategory(Intent.CATEGORY_OPENABLE);
            pick.setType("image/*");
            try { startActivityForResult(pick, REQ_SCAN); } catch (ActivityNotFoundException e2) { sendScan("error", ""); }
        }
    }

    private void scanDone(int result, Intent data) {
        Uri u = data != null && data.getData() != null ? data.getData() : scanUri;
        scanUri = null;
        if (result != RESULT_OK || u == null) { sendScan("cancel", ""); return; }
        try {
            InputImage image = InputImage.fromFilePath(this, u);
            TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).process(image)
                    .addOnSuccessListener(text -> sendScan("text", text.getText()))
                    .addOnFailureListener(e -> sendScan("error", ""));
        } catch (Exception e) {
            sendScan("error", "");
        }
    }

    /** Several photos from the gallery (the pages of a Statement of Facts), read in order. */
    private void startScanMany() {
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
        pick.addCategory(Intent.CATEGORY_OPENABLE);
        pick.setType("image/*");
        pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try { startActivityForResult(Intent.createChooser(pick, "Choose the pages"), REQ_SCAN_MANY); }
        catch (ActivityNotFoundException e) { sendScan("error", ""); }
    }

    private void scanManyDone(int result, Intent data) {
        ArrayList<Uri> pages = new ArrayList<>();
        if (result == RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) pages.add(clip.getItemAt(i).getUri());
            else if (data.getData() != null) pages.add(data.getData());
        }
        if (pages.isEmpty()) { sendScan("cancel", ""); return; }
        readPages(pages, 0, new StringBuilder(), 0);
    }

    private void readPages(ArrayList<Uri> pages, int i, StringBuilder text, int failed) {
        if (i >= pages.size()) {
            if (failed == pages.size()) sendScan("error", "");
            else sendScan("text", text.toString());
            return;
        }
        try {
            InputImage image = InputImage.fromFilePath(this, pages.get(i));
            TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).process(image)
                    .addOnSuccessListener(t -> { text.append(t.getText()).append('\n'); readPages(pages, i + 1, text, failed); })
                    .addOnFailureListener(e -> readPages(pages, i + 1, text, failed + 1));
        } catch (Exception e) {
            readPages(pages, i + 1, text, failed + 1);
        }
    }

    private void sendOcr(String id, String kind, String text) {
        String js = "window.__ocr && window.__ocr(" + JSONObject.quote(id) + "," + JSONObject.quote(kind) + "," + JSONObject.quote(text) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    private void sendScan(String kind, String text) {
        String js = "window.__scan && window.__scan(" + JSONObject.quote(kind) + "," + JSONObject.quote(text) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    // ---- Voice dictation ----

    private void startSpeech() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, REQ_MIC);
            return;
        }
        if (speech != null) speech.destroy();
        speech = SpeechRecognizer.createSpeechRecognizer(this);
        speech.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle b) { }
            @Override public void onBeginningOfSpeech() { }
            @Override public void onRmsChanged(float v) { }
            @Override public void onBufferReceived(byte[] b) { }
            @Override public void onEndOfSpeech() { }
            @Override public void onEvent(int t, Bundle b) { }

            @Override public void onPartialResults(Bundle b) { sendSpeech("partial", firstResult(b)); }

            @Override public void onResults(Bundle b) {
                sendSpeech("final", firstResult(b));
                sendSpeech("end", "");
            }

            @Override public void onError(int error) {
                String why;
                switch (error) {
                    case SpeechRecognizer.ERROR_NETWORK:
                    case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: why = "network"; break;
                    case SpeechRecognizer.ERROR_NO_MATCH:
                    case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: why = "no-speech"; break;
                    case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: why = "not-allowed"; break;
                    case SpeechRecognizer.ERROR_AUDIO: why = "audio-capture"; break;
                    default: why = "other";
                }
                sendSpeech("error", why);
                sendSpeech("end", "");
            }
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        if (!speechLang.isEmpty()) i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, speechLang);
        speech.startListening(i);
    }

    private static String firstResult(Bundle b) {
        ArrayList<String> r = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return r == null || r.isEmpty() ? "" : r.get(0);
    }

    private void sendSpeech(String kind, String text) {
        String js = "window.__speech && window.__speech(" + JSONObject.quote(kind) + "," + JSONObject.quote(text) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request != REQ_MIC) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) startSpeech();
        else { sendSpeech("error", "not-allowed"); sendSpeech("end", ""); }
    }

    // ---- What the page can ask of the app ----

    private class Bridge {
        @JavascriptInterface
        public void setAlerts(String json) {
            Alerts.schedule(MainActivity.this, json);
            if (Build.VERSION.SDK_INT >= 33 && json.length() > 2
                    && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(() -> requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, REQ_NOTIFY));
            }
        }

        // The page is ready: a notification that started the app is opened now.
        @JavascriptInterface
        public String takeOpen() {
            String o = openOnLoad;
            openOnLoad = null;
            return o == null ? "" : o;
        }

        @JavascriptInterface
        public boolean speechAvailable() {
            return SpeechRecognizer.isRecognitionAvailable(MainActivity.this);
        }

        @JavascriptInterface
        public void startSpeech(String lang) {
            speechLang = lang == null ? "" : lang;
            runOnUiThread(MainActivity.this::startSpeech);
        }

        /** Takes a photo and reads its text; the page gets window.__scan(kind, text). */
        @JavascriptInterface
        public void scanText() {
            runOnUiThread(MainActivity.this::startScan);
        }

        /** Reads the text in an image the page already has; the page gets window.__ocr(id, kind, text). */
        @JavascriptInterface
        public void readText(String id, String base64) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                Bitmap bm = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (bm == null) { sendOcr(id, "error", ""); return; }
                TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).process(InputImage.fromBitmap(bm, 0))
                        .addOnSuccessListener(t -> sendOcr(id, "text", t.getText()))
                        .addOnFailureListener(e -> sendOcr(id, "error", ""));
            } catch (Exception e) {
                sendOcr(id, "error", "");
            }
        }

        /** Chooses several photos and reads them all, in order. */
        @JavascriptInterface
        public void scanMany() {
            runOnUiThread(MainActivity.this::startScanMany);
        }

        @JavascriptInterface
        public void stopSpeech() {
            runOnUiThread(() -> { if (speech != null) speech.stopListening(); });
        }

        /** Saves a file in Downloads. */
        @JavascriptInterface
        public boolean saveFile(String name, String mime, String base64) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (u == null) return false;
                    try (OutputStream out = getContentResolver().openOutputStream(u)) { out.write(bytes); }
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir == null) return false;
                    dir.mkdirs();
                    try (OutputStream out = new FileOutputStream(new File(dir, name))) { out.write(bytes); }
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        /** Hands text to another app (WhatsApp, Gmail...). */
        @JavascriptInterface
        public void shareText(String text) {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT, text);
            Intent chooser = Intent.createChooser(send, "Share");
            runOnUiThread(() -> { try { startActivity(chooser); } catch (ActivityNotFoundException ignored) { } });
        }

        /** Hands a file to another app: Drive, Gmail, WhatsApp, Calendar... */
        @JavascriptInterface
        public void shareFile(String name, String mime, String base64) {
            try {
                File dir = new File(getCacheDir(), "share");
                dir.mkdirs();
                File f = new File(dir, name);
                try (OutputStream out = new FileOutputStream(f)) { out.write(Base64.decode(base64, Base64.DEFAULT)); }
                Uri u = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(mime);
                send.putExtra(Intent.EXTRA_STREAM, u);
                send.setClipData(ClipData.newRawUri(name, u));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                Intent chooser = Intent.createChooser(send, name);
                runOnUiThread(() -> {
                    try { startActivity(chooser); } catch (ActivityNotFoundException ignored) { }
                });
            } catch (Exception ignored) { }
        }
    }
}
