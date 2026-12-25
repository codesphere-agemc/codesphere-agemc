package club.codesphere.agemc;

import android.app.Application;
import androidx.annotation.NonNull;
import androidx.work.Configuration;
import androidx.work.RunnableScheduler;

/**
 * Sets up WorkManager for NotificationCheck. While the app's process is alive,
 * WorkManager would run timed work itself, but Android blocks the internet for
 * apps in the background, so those checks fail. Ignoring its in-app timer
 * leaves timed work to Android's job scheduler, which gives it internet.
 */
public class CodeSphereApp extends Application implements Configuration.Provider {

    private static final RunnableScheduler NO_IN_APP_TIMER = new RunnableScheduler() {
        @Override
        public void scheduleWithDelay(long delayInMillis, @NonNull Runnable runnable) {}

        @Override
        public void cancel(@NonNull Runnable runnable) {}
    };

    @NonNull
    @Override
    public Configuration getWorkManagerConfiguration() {
        return new Configuration.Builder().setRunnableScheduler(NO_IN_APP_TIMER).build();
    }
}
