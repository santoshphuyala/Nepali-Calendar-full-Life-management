package com.santoshphuyala.nepalicalendar;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(JsonExportPlugin.class);
        registerPlugin(LockScreenNotificationPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
