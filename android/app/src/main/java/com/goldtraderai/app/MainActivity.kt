package com.goldtraderai.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

private val Background = Color(0xFF0D141B)
private val Panel = Color(0xFF17232E)
private val Green = Color(0xFF36C98B)
private val Muted = Color(0xFF9BAAB7)
private val Gold = Color(0xFFF2C14E)
private val Blue = Color(0xFF65A9FF)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(
                background = Background,
                surface = Panel,
                primary = Green,
                onBackground = Color.White,
                onSurface = Color.White
            )) {
                GoldTraderScreen()
            }
        }
    }
}

private data class SpotResult(val price: Double?, val timestamp: String?, val error: String? = null)

private suspend fun loadSpot(): SpotResult = withContext(Dispatchers.IO) {
    try {
        val connection = (URL("https://xaus.com/api/v1/spot?compact=1").openConnection() as HttpURLConnection)
        connection.connectTimeout = 12000
        connection.readTimeout = 12000
        connection.requestMethod = "GET"
        try {
            val body = connection.inputStream.bufferedReader().use { it.readText() }
            val root = JSONObject(body)
            val state = root.optJSONObject("data_state")
            val status = state?.optString("status", "unknown") ?: "unknown"
            val price = if (root.isNull("spot_usd_oz")) null else root.optDouble("spot_usd_oz")
            val stamp = root.optString("price_as_of", root.optString("updated_at", ""))
            if (price == null || price <= 0.0 || status == "unavailable") {
                SpotResult(null, stamp, "A usable reference price is not available.")
            } else {
                SpotResult(price, stamp)
            }
        } finally {
            connection.disconnect()
        }
    } catch (e: Exception) {
        SpotResult(null, null, "Could not load the gold reference price. Check your connection.")
    }
}

@androidx.compose.runtime.Composable
private fun GoldTraderScreen() {
    var spot by remember { mutableStateOf<SpotResult?>(null) }
    var loading by remember { mutableStateOf(true) }
    var selectedTimeframe by remember { mutableStateOf("M5") }

    LaunchedEffect(Unit) {
        spot = loadSpot()
        loading = false
    }

    Surface(modifier = Modifier.fillMaxSize(), color = Background) {
        Column(
            modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp, vertical = 18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Column {
                    Text("GOLDTRADER AI", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 19.sp)
                    Text("GOLD MARKET", color = Muted, fontSize = 10.sp, letterSpacing = 2.sp)
                }
                Text("REFERENCE DATA", color = Green, fontSize = 10.sp, fontWeight = FontWeight.Bold)
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                MetricCard("SYMBOL", "XAUUSD", Modifier.weight(1f))
                MetricCard("TIMEFRAME", selectedTimeframe, Modifier.weight(1f))
            }

            Surface(color = Panel, shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                        Text("XAUUSD · $selectedTimeframe", color = Color.White, fontWeight = FontWeight.SemiBold)
                        Text("XAUS SPOT", color = Muted, fontSize = 10.sp)
                    }
                    // A chart placeholder is intentional until real timestamped series are connected.
                    Box(modifier = Modifier.fillMaxWidth().height(190.dp).background(Color(0xFF101A23), RoundedCornerShape(8.dp)), contentAlignment = Alignment.Center) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("PRICE CHART", color = Muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(8.dp))
                            Text("Historical chart data integration next", color = Muted, fontSize = 11.sp)
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("M1", "M5", "M15", "M30", "H1", "H4").forEach { tf ->
                            Button(
                                onClick = { selectedTimeframe = tf },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (selectedTimeframe == tf) Color(0xFF24513F) else Color(0xFF24313D),
                                    contentColor = Color.White
                                ),
                                shape = RoundedCornerShape(7.dp),
                                modifier = Modifier.weight(1f).height(34.dp),
                                contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp)
                            ) {
                                Text(tf, fontSize = 9.sp)
                            }
                        }
                    }
                }
            }

            Surface(color = Panel, shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("GOLD SPOT REFERENCE", color = Muted, fontSize = 10.sp, letterSpacing = 1.sp)
                    if (loading) {
                        CircularProgressIndicator(color = Green, modifier = Modifier.width(24.dp).height(24.dp))
                    } else if (spot?.price != null) {
                        Text("$" + String.format(Locale.US, "%,.2f", spot!!.price), color = Green, fontSize = 29.sp, fontWeight = FontWeight.Bold)
                        Text("Source: XAUS · Indicative spot reference, not a broker quote", color = Muted, fontSize = 10.sp)
                        Text("Updated: " + (spot!!.timestamp ?: "timestamp not supplied"), color = Muted, fontSize = 10.sp)
                    } else {
                        Text(spot?.error ?: "Price unavailable", color = Color(0xFFFFB86B), fontSize = 12.sp)
                    }
                }
            }

            Surface(color = Color(0xFF292536), shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Text("MT5 DEMO CONNECTION", color = Color(0xFFD4B7FF), fontSize = 10.sp, fontWeight = FontWeight.Bold)
                    Text("Not connected yet", color = Color.White, fontWeight = FontWeight.SemiBold)
                    Text("CXM MT5 read-only data bridge will be added after the Windows PC setup.", color = Muted, fontSize = 11.sp)
                }
            }

            Spacer(Modifier.weight(1f))
            Text("Prototype · No trading or order execution · Not financial advice", color = Muted, fontSize = 9.sp)
        }
    }
}

@androidx.compose.runtime.Composable
private fun MetricCard(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(color = Panel, shape = RoundedCornerShape(10.dp), modifier = modifier) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label, color = Muted, fontSize = 9.sp)
            Text(value, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
        }
    }
}
