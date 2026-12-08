package com.hostelcare.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@CapacitorPlugin(name = "FileBridgePlugin")
public class FileBridgePlugin extends Plugin {

    private final Map<String, File> pendingFiles = new ConcurrentHashMap<>();

    private String sanitizeFileName(String raw) {
        if (raw == null || raw.trim().isEmpty()) return "hostelcare-file";
        return raw.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    @PluginMethod
    public void beginWrite(PluginCall call) {
        try {
            String safeName = sanitizeFileName(call.getString("fileName"));
            File dir = new File(getContext().getFilesDir(), "shared_attachments");
            if (!dir.exists()) dir.mkdirs();

            String token = UUID.randomUUID().toString();
            File target = new File(dir, System.currentTimeMillis() + "_" + safeName);
            try (FileOutputStream fos = new FileOutputStream(target, false)) {
                fos.write(new byte[0]);
            }
            pendingFiles.put(token, target);

            JSObject ret = new JSObject();
            ret.put("token", token);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("beginWrite failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void appendChunk(PluginCall call) {
        try {
            String token = call.getString("token");
            String b64 = call.getString("base64Chunk");
            File target = token != null ? pendingFiles.get(token) : null;
            if (target == null || b64 == null) {
                call.reject("Invalid token or chunk");
                return;
            }
            byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
            try (FileOutputStream fos = new FileOutputStream(target, true)) {
                fos.write(bytes);
            }
            JSObject ret = new JSObject();
            ret.put("written", bytes.length);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("appendChunk failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void finishWrite(PluginCall call) {
        try {
            String token = call.getString("token");
            String safeName = sanitizeFileName(call.getString("fileName"));
            String mimeType = call.getString("mimeType");
            if (mimeType == null || mimeType.trim().isEmpty()) {
                mimeType = "application/octet-stream";
            }
            boolean openAfterSave = call.getBoolean("openAfterSave", true);

            File sourceFile = token != null ? pendingFiles.remove(token) : null;
            if (sourceFile == null || !sourceFile.exists()) {
                call.reject("Source file missing");
                return;
            }

            // 1. Save a copy to public Downloads/HostelCare
            String savedDisplayPath = "Downloads/HostelCare/" + safeName;
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/HostelCare");
                    ContentResolver resolver = getContext().getContentResolver();
                    Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        try (InputStream in = new FileInputStream(sourceFile);
                             OutputStream out = resolver.openOutputStream(uri)) {
                            if (out != null) {
                                byte[] buf = new byte[65536];
                                int len;
                                while ((len = in.read(buf)) > 0) {
                                    out.write(buf, 0, len);
                                }
                            }
                        }
                    }
                } else {
                    File dlDir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "HostelCare");
                    if (!dlDir.exists()) dlDir.mkdirs();
                    File outFile = new File(dlDir, safeName);
                    try (InputStream in = new FileInputStream(sourceFile);
                         OutputStream out = new FileOutputStream(outFile)) {
                        byte[] buf = new byte[65536];
                        int len;
                        while ((len = in.read(buf)) > 0) {
                            out.write(buf, 0, len);
                        }
                    }
                }
            } catch (Exception ignored) {
                // Even if MediaStore insert fails on older scoped edge cases, FileProvider open still works
            }

            // 2. Open with Android native app chooser via FileProvider
            boolean opened = false;
            if (openAfterSave) {
                try {
                    Uri contentUri = FileProvider.getUriForFile(
                            getContext(),
                            getContext().getPackageName() + ".fileprovider",
                            sourceFile
                    );
                    Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                    viewIntent.setDataAndType(contentUri, mimeType);
                    viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(Intent.createChooser(viewIntent, "Open with").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                    opened = true;
                } catch (Exception ignored) {}
            }

            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("savedPath", savedDisplayPath);
            ret.put("opened", opened);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("finishWrite failed: " + e.getMessage(), e);
        }
    }
}
