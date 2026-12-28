package io.github.leegeonjin.cametric;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PhotoAlbumPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
