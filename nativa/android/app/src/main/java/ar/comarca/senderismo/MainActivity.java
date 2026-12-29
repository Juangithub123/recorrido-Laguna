package ar.comarca.senderismo;

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle b) {
        registerPlugin(Campo.class);
        super.onCreate(b);
        // "Atrás" primero cierra lo que esté abierto en la app; si no hay nada, la manda al fondo sin cerrarla
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                getBridge().getWebView().evaluateJavascript("!!(window.comarcal&&comarcal.atras())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
            }
        });
    }
}
