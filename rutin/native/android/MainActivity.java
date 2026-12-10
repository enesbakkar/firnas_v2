package com.horizon.rutin;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DhikrOverlayPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
