package app.mirvisual;

import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Mismo papel que la web desde el primer fotograma y detrás de las barras del sistema.
        int fondo = ContextCompat.getColor(this, R.color.fondo);
        View web = getBridge().getWebView();
        web.setBackgroundColor(fondo);
        ((View) web.getParent()).setBackgroundColor(fondo);
    }
}
