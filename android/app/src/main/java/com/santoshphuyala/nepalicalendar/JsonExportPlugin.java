package com.santoshphuyala.nepalicalendar;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "JsonExport")
public class JsonExportPlugin extends Plugin {
    private String filename(PluginCall call) {
        String name = call.getString("filename", "export.json").replaceAll("[^a-zA-Z0-9._-]", "_");
        if (name.isEmpty() || !name.toLowerCase(java.util.Locale.ROOT).endsWith(".json")) return "export.json";
        return name;
    }

    @PluginMethod
    public void save(PluginCall call) {
        if (call.getString("content") == null) { call.reject("No JSON content provided."); return; }
        try {
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("application/json");
            intent.putExtra(Intent.EXTRA_TITLE, filename(call));
            startActivityForResult(call, intent, "savedDocument");
        } catch (Exception e) { call.reject("Unable to open the Android save picker.", e); }
    }

    @ActivityCallback
    private void savedDocument(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            JSObject response = new JSObject(); response.put("cancelled", true); call.resolve(response); return;
        }
        try (OutputStream output = getContext().getContentResolver().openOutputStream(data.getData(), "w")) {
            if (output == null) throw new java.io.IOException("Selected location could not be opened.");
            output.write(call.getString("content", "").getBytes(StandardCharsets.UTF_8));
            output.flush();
            call.resolve();
        } catch (Exception e) { call.reject("Could not save the JSON file: " + e.getMessage(), e); }
    }

    private void deleteTree(File file) {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) deleteTree(child);
        file.delete();
    }

    @PluginMethod
    public void share(PluginCall call) {
        String content = call.getString("content");
        if (content == null) { call.reject("No JSON content provided."); return; }
        try {
            File dir = new File(getContext().getCacheDir(), "json-exports");
            if (!dir.exists() && !dir.mkdirs()) throw new java.io.IOException("Could not prepare temporary file.");
            File[] old = dir.listFiles();
            if (old != null) for (File file : old) if (file.lastModified() < System.currentTimeMillis() - 86400000L) deleteTree(file);
            File folder = new File(dir, java.util.UUID.randomUUID().toString());
            if (!folder.mkdirs()) throw new java.io.IOException("Could not prepare temporary file.");
            File file = new File(folder, filename(call));
            try (FileOutputStream output = new FileOutputStream(file)) { output.write(content.getBytes(StandardCharsets.UTF_8)); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType("application/json");
            intent.putExtra(Intent.EXTRA_STREAM, uri);
            intent.setClipData(android.content.ClipData.newRawUri("JSON file", uri));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(intent, "Share JSON file");
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);
            call.resolve();
        } catch (Exception e) { call.reject("Could not open Android sharing: " + e.getMessage(), e); }
    }
}
