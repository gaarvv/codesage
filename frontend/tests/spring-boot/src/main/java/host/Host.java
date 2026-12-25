package host;

import java.util.Scanner;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;

/** Starts one of the generated apps when told to, so compare.mjs can send it requests. */
public class Host {
  public static void main(String[] args) throws Exception {
    ConfigurableApplicationContext app = null;
    int count = 0;
    Scanner in = new Scanner(System.in);
    System.out.println("HOST ready");
    while (in.hasNextLine()) {
      String name = in.nextLine().trim();
      if (app != null) app.close();
      app = null;
      try {
        app = SpringApplication.run(Class.forName(name + ".App"),
            "--server.port=0", "--spring.jpa.hibernate.ddl-auto=create", "--spring.main.banner-mode=off",
            "--spring.datasource.url=jdbc:h2:mem:" + name + (count++), "--logging.level.root=OFF");
        System.out.println("HOST port " + app.getEnvironment().getProperty("local.server.port"));
      } catch (Throwable e) {
        Throwable root = e;
        while (root.getCause() != null) root = root.getCause();
        System.out.println("HOST failed " + String.valueOf(root.getMessage()).replace('\n', ' '));
      }
    }
  }
}
