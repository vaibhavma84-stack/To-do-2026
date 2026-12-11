package io.github.vaibhavma84.todo2026;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Notifications at set times, even with the app closed: to-do reminders and certificates
 * coming due. The page sends the whole list each time it changes; it's kept so the alarms
 * can be set again after the phone restarts.
 */
public class Alerts extends BroadcastReceiver {
    private static final String PREFS = "alerts";
    private static final String CHANNEL = "reminders";
    private static final int MAX = 400;

    static void schedule(Context ctx, String json) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        int old = p.getInt("count", 0);
        for (int i = 0; i < old; i++) am.cancel(pending(ctx, i, null));
        int n = 0;
        try {
            JSONArray list = new JSONArray(json);
            long now = System.currentTimeMillis();
            for (int i = 0; i < list.length() && n < MAX; i++) {
                JSONObject a = list.getJSONObject(i);
                long at = a.optLong("at");
                if (at <= now) continue;
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(ctx, n, a));
                n++;
            }
        } catch (Exception ignored) { }
        p.edit().putString("list", json).putInt("count", n).apply();
    }

    private static PendingIntent pending(Context ctx, int i, JSONObject a) {
        Intent it = new Intent(ctx, Alerts.class).setAction("io.github.vaibhavma84.todo2026.ALERT");
        if (a != null) {
            it.putExtra("title", a.optString("title"));
            it.putExtra("body", a.optString("body"));
            it.putExtra("open", a.optString("open"));
            it.putExtra("n", i);
        }
        return PendingIntent.getBroadcast(ctx, i, it, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            schedule(ctx, ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("list", "[]"));
            return;
        }
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_HIGH));
        }
        Intent open = new Intent(ctx, MainActivity.class).putExtra("open", intent.getStringExtra("open"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int id = (intent.getStringExtra("title") + intent.getStringExtra("body")).hashCode();
        PendingIntent tap = PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(ctx, CHANNEL) : new Notification.Builder(ctx);
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(intent.getStringExtra("title"))
                .setContentText(intent.getStringExtra("body"))
                .setStyle(new Notification.BigTextStyle().bigText(intent.getStringExtra("body")))
                .setContentIntent(tap)
                .setAutoCancel(true);
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        try { nm.notify(id, b.build()); } catch (SecurityException ignored) { }
    }
}
