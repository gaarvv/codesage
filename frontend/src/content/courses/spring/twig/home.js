// What Twig gets at home: a database that stays, a way for the real Git to fetch from it, and tests.
import { code } from '../../../../export/readme.js'
import { file } from '../parts.js'

export const NOTES = [
  '## Clone it with the real Git',
  'Make a few commits on the page. Then let the real Git fetch them, while the app is running:',
  code('git clone http://localhost:8080/twig.git\ncd twig\ngit log --graph --all --oneline'),
  'It checks every single hash on the way, and finds nothing to complain about. That’s because Twig writes its texts, trees and commits exactly as Git does. Only fetching works: to send something back with `git push`, you’d have to learn a bit more of its language.',
  'Your history is in the folder `data`, and is still there after a restart.',
]

export const HOME = [
  file('home.properties', `# The database is a file, so your history stays.
spring.datasource.url=jdbc:h2:file:./data/twig
`),
  file('CloneController.java', `import jakarta.persistence.EntityManager;
import java.util.zip.DeflaterOutputStream;

/**
 * Lets the real Git fetch everything: git clone http://localhost:8080/twig.git
 * It asks for the branches first, and then for one thing after the other, by its hash.
 */
@RestController
@RequestMapping("/twig.git")
@Transactional(readOnly = true)
class CloneController {
  private final Twig twig;
  private final EntityManager database;

  CloneController(Twig twig, EntityManager database) {
    this.twig = twig;
    this.database = database;
  }

  @GetMapping("/HEAD")
  public String head() {
    return "ref: refs/heads/main\\n";
  }

  @GetMapping("/info/refs")
  public String branches() {
    return twig.branches().stream().map(b -> b.head() + "\\trefs/heads/" + b.name() + "\\n").collect(Collectors.joining());
  }

  /** Git keeps its things in 256 folders, named after the first two letters of the hash. */
  @GetMapping("/objects/{folder:[0-9a-f]{2}}/{rest:[0-9a-f]{38}}")
  public byte[] thing(@PathVariable String folder, @PathVariable String rest) throws IOException {
    String hash = folder + rest;
    Commit commit = database.find(Commit.class, hash);
    if (commit != null) {
      return packed("commit", Format.commit(commit.getTree().getHash(), commit.getParents(), commit.getAuthor(), commit.getMadeAt(), commit.getMessage()));
    }
    if (database.find(Tree.class, hash) != null) {
      SortedMap<String, String> files = new TreeMap<>();
      database.createQuery("SELECT e FROM Entry e WHERE e.tree.hash = :hash", Entry.class).setParameter("hash", hash)
          .getResultList().forEach(e -> files.put(e.getPath(), e.getBlob().getHash()));
      return packed("tree", Format.tree(files));
    }
    return packed("blob", twig.text(hash).getBytes(StandardCharsets.UTF_8));
  }

  /** The same bytes that the hash is made of, only smaller. */
  private static byte[] packed(String kind, byte[] content) throws IOException {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    try (var small = new DeflaterOutputStream(out)) {
      small.write((kind + " " + content.length + "\\0").getBytes(StandardCharsets.UTF_8));
      small.write(content);
    }
    return out.toByteArray();
  }
}
`),
  file('LinesTest.java', `/** Comparing needs no database and no Spring, so these take a few milliseconds. */
class LinesTest {

  private String compared(String before, String after) {
    return Lines.compare(Lines.of(before), Lines.of(after)).stream()
        .map(line -> Map.of(Kind.SAME, " ", Kind.GONE, "-", Kind.NEW, "+").get(line.kind()) + line.text().strip())
        .collect(Collectors.joining(","));
  }

  @Test
  void whatIsTheSameStays() {
    assertEquals(" a,-b,+x, c", compared("a\\nb\\nc\\n", "a\\nx\\nc\\n"));
  }

  @Test
  void aNewLineOnTopMovesTheOthersButChangesNothing() {
    assertEquals("+new, a, b", compared("a\\nb\\n", "new\\na\\nb\\n"));
  }

  @Test
  void anEmptyTextHasNoLines() {
    assertEquals("", compared("", ""));
    assertEquals("+a", compared("", "a\\n"));
  }

  @Test
  void theHashIsTheOneFromGit() {
    assertEquals("ce013625030ba8dba906f756967f9e9ca394464a", Hash.of("blob", "hello\\n".getBytes(StandardCharsets.UTF_8)));
  }
}
`),
  file('ApplicationTest.java', `import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.io.TempDir;

import static org.junit.jupiter.api.Assumptions.assumeTrue;

/** Starts the whole app with an empty database, makes a small history, and lets the real Git look at it. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = "spring.datasource.url=jdbc:h2:mem:test")
class ApplicationTest {
  private static final Instant NOON = Instant.parse("2026-01-01T12:00:00Z");

  @Autowired
  private Twig twig;

  @LocalServerPort
  private int port;

  @TempDir
  private Path folder;

  /** Runs a command, and gives back what it said. */
  private String run(Path where, String... command) throws Exception {
    Process process = new ProcessBuilder(command).directory(where.toFile()).redirectErrorStream(true).start();
    String said = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
    assertEquals(0, process.waitFor(), said);
    return said.strip();
  }

  @Test
  void theRealGitCanCloneIt() throws Exception {
    assumeTrue(gitIsThere(), "There's no git on this computer.");
    twig.commit("main", "Ada", "A first step", Map.of("notes.txt", "one\\ntwo\\nthree\\n"), null, NOON);
    twig.branch("ideas", "main");
    twig.commit("ideas", "Bo", "At the bottom", Map.of("notes.txt", "one\\ntwo\\nthree\\nfour\\n"), null, NOON.plusSeconds(60));
    twig.commit("main", "Ada", "At the top", Map.of("notes.txt", "zero\\none\\ntwo\\nthree\\n"), null, NOON.plusSeconds(120));
    Merged merged = twig.merge("main", "ideas", "Ada", NOON.plusSeconds(180));

    run(folder, "git", "clone", "--quiet", "http://localhost:" + port + "/twig.git", "copy");
    Path copy = folder.resolve("copy");

    assertEquals(merged.commit().hash(), run(copy, "git", "rev-parse", "HEAD"));
    assertEquals("4", run(copy, "git", "rev-list", "--count", "HEAD"));
    assertEquals("zero\\none\\ntwo\\nthree\\nfour\\n", Files.readString(copy.resolve("notes.txt")));
    run(copy, "git", "fsck", "--strict");
  }

  private boolean gitIsThere() {
    try {
      return new ProcessBuilder("git", "--version").start().waitFor() == 0;
    } catch (IOException | InterruptedException e) {
      return false;
    }
  }
}
`),
]
