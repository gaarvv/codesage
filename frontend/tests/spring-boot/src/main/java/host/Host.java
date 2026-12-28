package host;

import java.util.ArrayList;
import java.util.List;
import java.util.Scanner;
import org.junit.platform.engine.discovery.DiscoverySelectors;
import org.junit.platform.launcher.core.LauncherDiscoveryRequestBuilder;
import org.junit.platform.launcher.core.LauncherFactory;
import org.junit.platform.launcher.listeners.SummaryGeneratingListener;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;

/** Starts one of the generated apps, runs its JUnit tests, or works with its objects, when a comparison asks. */
public class Host {
  public static void main(String[] args) throws Exception {
    ConfigurableApplicationContext app = null;
    int count = 0;
    Scanner in = new Scanner(System.in);
    System.out.println("HOST ready");
    while (in.hasNextLine()) {
      String line = in.nextLine().trim();
      if (line.startsWith("{")) {
        System.out.println("HOST " + Objects.answer(line));
        continue;
      }
      String[] words = line.split("\t");
      if (app != null) app.close();
      app = null;
      try {
        if (words[0].equals("junit")) {
          var listener = new SummaryGeneratingListener();
          LauncherFactory.create().execute(LauncherDiscoveryRequestBuilder.request().selectors(DiscoverySelectors.selectPackage(words[1])).build(), listener);
          var summary = listener.getSummary();
          System.out.println("HOST junit " + summary.getTestsSucceededCount() + " " + summary.getTestsFailedCount()
              + summary.getFailures().stream().map(f -> " | " + f.getTestIdentifier().getDisplayName() + ": " + f.getException().getMessage()).reduce("", String::concat).replace('\n', ' '));
          continue;
        }
        List<String> settings = new ArrayList<>(List.of("--server.port=0", "--spring.jpa.hibernate.ddl-auto=create", "--spring.main.banner-mode=off",
            "--spring.datasource.url=jdbc:h2:mem:" + words[0] + (count++), "--logging.level.root=OFF",
            // Redis is only there for the programs that ask for it. Without this, @Cacheable would use it too.
            "--spring.cache.type=simple", "--spring.data.redis.repositories.enabled=false", "--spring.data.redis.timeout=300ms"));
        // Spring would join two values for one name, so what's asked for takes the place of what's above.
        for (String own : List.of(words).subList(1, words.length)) {
          settings.removeIf(one -> one.startsWith(own.substring(0, own.indexOf('=') + 1)));
          settings.add(own);
        }
        app = SpringApplication.run(Class.forName(words[0] + ".App"), settings.toArray(String[]::new));
        System.out.println("HOST port " + app.getEnvironment().getProperty("local.server.port"));
      } catch (Throwable e) {
        Throwable root = e;
        while (root.getCause() != null) root = root.getCause();
        System.out.println("HOST failed " + String.valueOf(root.getMessage()).replace('\n', ' '));
      }
    }
  }
}
