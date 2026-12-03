package ug.ac.seeta.permits;

import android.os.Bundle;
import android.os.Environment;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import android.media.MediaScannerConnection;
import java.io.File;
import java.io.FileOutputStream;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    this.bridge.getWebView().addJavascriptInterface(new Object() {
      @JavascriptInterface
      public String saveBase64Png(String dataUrl, String fileName) {
        try {
          String b64 = dataUrl.contains(",") ? dataUrl.split(",")[1] : dataUrl;
          byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
          File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
          if (!dir.exists()) dir.mkdirs();
          File out = new File(dir, fileName);
          FileOutputStream fos = new FileOutputStream(out);
          fos.write(bytes); fos.flush(); fos.close();
          MediaScannerConnection.scanFile(MainActivity.this, new String[]{out.getAbsolutePath()}, new String[]{"image/png"}, null);
          runOnUiThread(() -> Toast.makeText(MainActivity.this, "Saved to Downloads: " + fileName, Toast.LENGTH_LONG).show());
          return out.getAbsolutePath();
        } catch (Exception e) { return "ERR:" + e.getMessage(); }
      }
    }, "AndroidPermitSaver");
  }
}