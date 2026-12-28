package io.github.leegeonjin.cametric;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.annotation.RequiresApi;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/** Saves a JPEG to Pictures/CAMetric, where the gallery picks it up. */
@CapacitorPlugin(
    name = "PhotoAlbum",
    permissions = @Permission(alias = PhotoAlbumPlugin.STORAGE, strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE })
)
public class PhotoAlbumPlugin extends Plugin {

    static final String STORAGE = "storage";
    private static final String ALBUM = "CAMetric";

    @PluginMethod
    public void saveJpeg(PluginCall call) {
        // Scoped storage (Android 10+) lets an app add its own images without any permission.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState(STORAGE) != PermissionState.GRANTED) {
            requestPermissionForAlias(STORAGE, call, "onStoragePermission");
            return;
        }
        save(call);
    }

    @PermissionCallback
    private void onStoragePermission(PluginCall call) {
        if (getPermissionState(STORAGE) == PermissionState.GRANTED) {
            save(call);
        } else {
            call.reject("Storage permission denied");
        }
    }

    private void save(PluginCall call) {
        String filename = call.getString("filename");
        String data = call.getString("data");
        if (filename == null || data == null) {
            call.reject("filename and data are required");
            return;
        }
        try {
            byte[] jpeg = Base64.decode(data, Base64.DEFAULT);
            String name = new File(filename).getName();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                saveToMediaStore(name, jpeg);
            } else {
                saveToPublicPictures(name, jpeg);
            }
            call.resolve();
        } catch (IOException | RuntimeException e) {
            call.reject("Could not save photo", e);
        }
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private void saveToMediaStore(String name, byte[] jpeg) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
        values.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
        values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + ALBUM);
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri uri = resolver.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values);
        if (uri == null) throw new IOException("MediaStore rejected the photo");
        try {
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) throw new IOException("MediaStore returned no stream");
                out.write(jpeg);
            }
            values.clear();
            values.put(MediaStore.Images.Media.IS_PENDING, 0);
            resolver.update(uri, values, null, null);
        } catch (IOException | RuntimeException e) {
            resolver.delete(uri, null, null);
            throw e;
        }
    }

    @SuppressWarnings("deprecation")
    private void saveToPublicPictures(String name, byte[] jpeg) throws IOException {
        File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), ALBUM);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Could not create " + dir);
        File file = new File(dir, name);
        try (OutputStream out = new FileOutputStream(file)) {
            out.write(jpeg);
        }
        MediaScannerConnection.scanFile(getContext(), new String[] { file.getPath() }, new String[] { "image/jpeg" }, null);
    }
}
