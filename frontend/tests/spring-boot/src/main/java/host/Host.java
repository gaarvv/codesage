package host;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Scanner;
import org.hibernate.resource.jdbc.spi.StatementInspector;
import org.junit.platform.engine.discovery.DiscoverySelectors;
import org.junit.platform.engine.TestExecutionResult;
import org.junit.platform.launcher.TestExecutionListener;
import org.junit.platform.launcher.TestIdentifier;
import org.junit.platform.launcher.core.LauncherDiscoveryRequestBuilder;
import org.junit.platform.launcher.core.LauncherFactory;
import org.junit.platform.launcher.listeners.SummaryGeneratingListener;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.core.env.SystemEnvironmentPropertySource;
import org.springframework.web.context.support.StandardServletEnvironment;

/** Starts one of the generated apps, runs its JUnit tests, or works with its objects, when a comparison asks. */
public class Host {
  /** Hears every statement that Hibernate sends to the database. */
  public static class Ear implements StatementInspector {
    static final List<String> HEARD = Collections.synchronizedList(new ArrayList<>());
    @Override public String inspect(String sql) { HEARD.add(sql); return sql; }
  }

  /** What's behind an exception, for the report. It's not compared. */
  private static String root(Throwable e) {
    Throwable last = e;
    while (last.getCause() != null && last.getCause() != last) last = last.getCause();
    return last == e ? "" : "\nCaused by: " + last;
  }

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
      if (line.equals("close")) {
        if (app != null) app.close();
        app = null;
        System.out.println("HOST closed");
        continue;
      }
      if (line.equals("sql")) {
        String heard = String.join("\t", Ear.HEARD).replace('\n', ' ');
        Ear.HEARD.clear(); // before the answer, because the next request may come right after it
        System.out.println("HOST " + heard);
        continue;
      }
      String[] words = line.split("\t");
      if (app != null) app.close();
      app = null;
      try {
        if (words[0].equals("tests")) {
          // Each test of a package: its class, its name, and what went wrong.
          for (String own : List.of(words).subList(2, words.length)) System.setProperty(own.substring(0, own.indexOf('=')), own.substring(own.indexOf('=') + 1));
          List<String> told = Collections.synchronizedList(new ArrayList<>());
          LauncherFactory.create().execute(LauncherDiscoveryRequestBuilder.request().selectors(DiscoverySelectors.selectPackage(words[1])).build(), new TestExecutionListener() {
            @Override public void executionSkipped(TestIdentifier id, String reason) { told.add(id.getParentId().map(x -> x.replaceAll(".*\\.", "").replaceAll("].*", "")).orElse("") + "\u0001" + id.getDisplayName() + "\u0001skipped\u0001" + reason); }
            @Override public void executionFinished(TestIdentifier id, TestExecutionResult result) {
              if (!id.isTest() && result.getThrowable().isEmpty()) return;
              String home = id.getUniqueId().replaceAll(".*\\[class:[^\\]]*\\.([^\\].]*)\\].*", "$1");
              told.add(home + "\u0001" + id.getDisplayName() + "\u0001" + result.getStatus() + "\u0001" + result.getThrowable().map(e -> e.getClass().getSimpleName() + ": " + e.getMessage() + root(e)).orElse(""));
            }
          });
          for (String own : List.of(words).subList(2, words.length)) System.clearProperty(own.substring(0, own.indexOf('=')));
          System.out.println("HOST tests " + String.join("\u0002", told).replace("\n", "\u0003").replace("\r", ""));
          continue;
        }
        if (words[0].equals("junit")) {
          var listener = new SummaryGeneratingListener();
          LauncherFactory.create().execute(LauncherDiscoveryRequestBuilder.request().selectors(DiscoverySelectors.selectPackage(words[1])).build(), listener);
          var summary = listener.getSummary();
          System.out.println("HOST junit " + summary.getTestsSucceededCount() + " " + summary.getTestsFailedCount()
              + summary.getFailures().stream().map(f -> " | " + f.getTestIdentifier().getDisplayName() + ": " + f.getException().getMessage()).reduce("", String::concat).replace('\n', ' '));
          continue;
        }
        List<String> settings = new ArrayList<>(List.of("--server.port=0", "--spring.jpa.hibernate.ddl-auto=create", "--spring.main.banner-mode=off",
            "--spring.flyway.enabled=false", "--spring.jpa.properties.hibernate.session_factory.statement_inspector=host.Host$Ear",
            "--spring.datasource.url=jdbc:h2:mem:" + words[0] + (count++), "--logging.level.root=OFF",
            // Redis is only there for the programs that ask for it. Without this, @Cacheable would use it too.
            "--spring.cache.type=simple", "--spring.data.redis.repositories.enabled=false", "--spring.data.redis.timeout=300ms"));
        // Spring would join two values for one name, so what's asked for takes the place of what's above.
        Map<String, Object> machine = new HashMap<>();
        for (String own : List.of(words).subList(1, words.length)) {
          if (own.startsWith("ENV:")) { machine.put(own.substring(4, own.indexOf('=')), own.substring(own.indexOf('=') + 1)); continue; }
          settings.removeIf(one -> one.startsWith(own.substring(0, own.indexOf('=') + 1)));
          settings.add(own);
        }
        SpringApplication one = new SpringApplication(Class.forName(words[0] + ".App"));
        if (!machine.isEmpty()) {
          // As if they were the variables of this machine.
          var environment = new StandardServletEnvironment();
          environment.getPropertySources().replace("systemEnvironment", new SystemEnvironmentPropertySource("systemEnvironment", machine));
          one.setEnvironment(environment);
        }
        app = one.run(settings.toArray(String[]::new));
        System.out.println("HOST port " + app.getEnvironment().getProperty("local.server.port"));
      } catch (Throwable e) {
        Throwable root = e;
        while (root.getCause() != null) root = root.getCause();
        System.out.println("HOST failed " + String.valueOf(root.getMessage()).replace('\n', ' '));
      }
    }
  }
}
