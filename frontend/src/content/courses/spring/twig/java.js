// The Java of Twig: a small Git. What comes with it, what the learner starts from, and Sage's solution.
import { file } from '../parts.js'

export const GIVEN = [
  file('Format.java', `/** How Git writes things down, byte by byte. It has been like this since 2005. */
class Format {

  /** The files of a tree: for each one its name, and the hash of its text as 20 bytes. */
  static byte[] tree(SortedMap<String, String> files) {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    files.forEach((path, hash) -> {
      out.writeBytes(("100644 " + path + "\\0").getBytes(StandardCharsets.UTF_8));
      out.writeBytes(HexFormat.of().parseHex(hash));
    });
    return out.toByteArray();
  }

  /** A commit: its tree, the commits before it, who, when and why. */
  static byte[] commit(String tree, List<String> parents, String author, Instant madeAt, String message) {
    StringBuilder text = new StringBuilder("tree " + tree + "\\n");
    for (String parent : parents) {
      text.append("parent " + parent + "\\n");
    }
    String mail = author.toLowerCase().replaceAll("[^a-z0-9]+", ".") + "@twig.example";
    String who = author + " <" + mail + "> " + madeAt.getEpochSecond() + " +0000\\n";
    text.append("author " + who + "committer " + who + "\\n" + message + "\\n");
    return text.toString().getBytes(StandardCharsets.UTF_8);
  }
}
`),
  file('Views.java', `/** One line of a comparison. It still has its line break at the end. */
record Line(Kind kind, String text) {}

enum Kind { SAME, GONE, NEW }

/** What a commit has done to one file. */
record FileChange(String path, List<Line> lines) {}

/** One page of the history, the newest first. */
record LogPage(List<CommitView> commits, int page, int pages, long total) {}

record BranchView(String name, String head) {}

enum Outcome { UP_TO_DATE, FORWARD, MERGED, CONFLICT }

/** How a merge went. With a conflict there's no commit, but the text of each file that needs a human. */
record Merged(Outcome outcome, CommitView commit, Map<String, String> conflicts) {}
`),
  file('Problems.java', `/** There's no such thing: 404. */
class NotFound extends RuntimeException {
  NotFound(String message) {
    super(message);
  }
}

/** It's there, but it can't be done right now: 409. */
class Refused extends RuntimeException {
  Refused(String message) {
    super(message);
  }
}

@RestControllerAdvice
class Problems {

  @ExceptionHandler
  ProblemDetail notFound(NotFound e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
  }

  @ExceptionHandler
  ProblemDetail refused(Refused e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
  }
}
`),
  file('TwigController.java', `record NewText(@NotNull String text) {}

record TextView(String hash, String text) {}

/** \`time\` is in seconds, as in Git. Without one, it's now. */
record NewCommit(
    @NotBlank String branch,
    @NotBlank @Pattern(regexp = "[^<>\\n]{1,40}") String author,
    @NotBlank String message,
    @NotEmpty Map<@Pattern(regexp = "\\\\w[\\\\w. -]*") String, @NotNull @Size(max = 100000) String> files,
    String merges,
    Long time) {}

record TwoTexts(@NotNull String before, @NotNull String after) {}

record NewBranch(@NotBlank @Pattern(regexp = "\\\\w[\\\\w-]*") String name, @NotBlank String at) {}

record NewMerge(@NotBlank String into, @NotBlank String from, @NotBlank @Pattern(regexp = "[^<>\\n]{1,40}") String author, Long time) {}

@RestController
@RequestMapping("/api")
class TwigController {
  private final Twig twig;

  TwigController(Twig twig) {
    this.twig = twig;
  }

  @PostMapping("/texts")
  TextView keep(@Valid @RequestBody NewText sent) {
    return new TextView(twig.keep(sent.text()), sent.text());
  }

  @GetMapping("/texts/{hash}")
  TextView text(@PathVariable String hash) {
    return new TextView(hash, twig.text(hash));
  }

  @PostMapping("/commits")
  @ResponseStatus(HttpStatus.CREATED)
  CommitView commit(@Valid @RequestBody NewCommit sent) {
    return CommitView.of(twig.commit(sent.branch(), sent.author(), sent.message().strip(), sent.files(), sent.merges(), at(sent.time())));
  }

  @GetMapping("/commits/{name}")
  CommitView find(@PathVariable String name) {
    return CommitView.of(twig.find(name));
  }

  @GetMapping("/commits/{name}/files")
  Map<String, String> files(@PathVariable String name) {
    return twig.files(name);
  }

  @GetMapping("/commits/{name}/log")
  LogPage log(@PathVariable String name, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
    return twig.log(name, Math.max(page, 0), Math.clamp(size, 1, 100));
  }

  @GetMapping("/commits/{name}/changes")
  List<FileChange> changes(@PathVariable String name) {
    return twig.changes(name);
  }

  @PostMapping("/compare")
  List<Line> compare(@Valid @RequestBody TwoTexts sent) {
    return Lines.compare(Lines.of(sent.before()), Lines.of(sent.after()));
  }

  @GetMapping("/branches")
  List<BranchView> branches() {
    return twig.branches();
  }

  @PostMapping("/branches")
  @ResponseStatus(HttpStatus.CREATED)
  BranchView branch(@Valid @RequestBody NewBranch sent) {
    return twig.branch(sent.name(), sent.at());
  }

  @PostMapping("/merges")
  ResponseEntity<Merged> merge(@Valid @RequestBody NewMerge sent) {
    Merged merged = twig.merge(sent.into(), sent.from(), sent.author(), at(sent.time()));
    return ResponseEntity.status(merged.outcome() == Outcome.CONFLICT ? 409 : 200).body(merged);
  }

  private Instant at(Long seconds) {
    return Instant.ofEpochSecond(seconds == null ? Instant.now().getEpochSecond() : seconds);
  }
}
`),
  file('application.properties', `# The scripts make the tables. Hibernate only looks whether they fit.
spring.jpa.hibernate.ddl-auto=validate
# Everything that the database is asked, so that you can count along.
spring.jpa.show-sql=true
`),
]

const LINES_START = `/** Finds out what has happened between two texts. */
class Lines {

  /** The lines of a text, each with its line break. Put together again, they're exactly the text. */
  static List<String> of(String text) {
    return text.isEmpty() ? List.of() : List.of(text.split("(?<=\\n)"));
  }

  /** What stayed, what went, and what is new, from top to bottom. */
  static List<Line> compare(List<String> before, List<String> after) {
    return List.of();
  }
}
`

export const START = {
  'Hash.java': `/** The name that a thing gets from what's in it. */
class Hash {

  /** SHA-1 of the kind, a space, the number of bytes, a zero, and then the content itself. */
  static String of(String kind, byte[] content) {
    return "";
  }
}
`,
  'Blob.java': `/** A text. Its hash is its name. */
class Blob {
  private String hash;
  private String text;

  protected Blob() {}

  Blob(String hash, String text) {
    this.hash = hash;
    this.text = text;
  }

  public String getHash() { return hash; }
  public String getText() { return text; }
}
`,
  'V1__texts.sql': `-- The table for Blob: hash and text.
`,
  'Tree.java': `/** All files at one moment. */
class Tree {
  private String hash;
  private List<Entry> entries = new ArrayList<>();

  protected Tree() {}

  Tree(String hash) {
    this.hash = hash;
  }

  void add(String path, Blob blob) {
    entries.add(new Entry(this, path, blob));
  }

  public String getHash() { return hash; }
}

/** One file in a tree: its name, and which text it has. */
class Entry {
  private Long id;
  private Tree tree;
  private String path;
  private Blob blob;

  protected Entry() {}

  Entry(Tree tree, String path, Blob blob) {
    this.tree = tree;
    this.path = path;
    this.blob = blob;
  }

  public String getPath() { return path; }
  public Blob getBlob() { return blob; }
}
`,
  'Commit.java': `/** Who has changed what, when and why. */
class Commit {
  private String hash;
  private Tree tree;
  private Commit parent;
  private String author;
  private String message;
  private Instant madeAt;

  protected Commit() {}

  Commit(Tree tree, Commit parent, String author, String message, Instant madeAt) {
    this.tree = tree;
    this.parent = parent;
    this.author = author;
    this.message = message;
    this.madeAt = madeAt;
    this.hash = Hash.of("commit", Format.commit(tree.getHash(), getParents(), author, madeAt, message));
  }

  /** The hashes of the commits before this one. The very first has none. */
  List<String> getParents() {
    return parent == null ? List.of() : List.of(parent.getHash());
  }

  public String getHash() { return hash; }
  public Tree getTree() { return tree; }
  public Commit getParent() { return parent; }
  public String getAuthor() { return author; }
  public String getMessage() { return message; }
  public Instant getMadeAt() { return madeAt; }
}

/** What others get to see of a commit. */
record CommitView(String hash, List<String> parents, String author, String message, Instant madeAt) {
  static CommitView of(Commit commit) {
    return null;
  }
}
`,
  'Branch.java': `/** A name for the newest commit of a line. */
class Branch {
  private String name;
  private Commit head;

  protected Branch() {}

  Branch(String name, Commit head) {
    this.name = name;
    this.head = head;
  }

  void moveTo(Commit commit) {
    this.head = commit;
  }

  public String getName() { return name; }
  public Commit getHead() { return head; }
}
`,
  'V2__commits.sql': `-- The tables for Tree, Entry, Commit and Branch.
`,
  'V3__merges.sql': `-- Step 7: the second commit before a merge.
`,
  'Lines.java': LINES_START,
  'Merge.java': `/** Step 8: puts two changed texts together, if both come from the same one. */
class Merge {
}
`,
  'Twig.java': `/** Everything that your Git can do. The controller only passes it on. */
@Service
class Twig {

  /** Step 1: stores a text, and gives back its hash. */
  @Transactional
  public String keep(String text) {
    return Hash.of("blob", text.getBytes(StandardCharsets.UTF_8));
  }

  /** Step 1: the text with this hash. */
  @Transactional(readOnly = true)
  public String text(String hash) {
    throw new NotFound("There's no text " + hash + ".");
  }

  /** Step 2: a new commit on top of a branch. \`merges\` stays empty until step 8. */
  @Transactional
  public Commit commit(String branch, String author, String message, Map<String, String> files, String merges, Instant madeAt) {
    throw new UnsupportedOperationException("That's step 2.");
  }

  /** Step 3: the commit with this name. It's a branch, or the beginning of a hash. */
  @Transactional(readOnly = true)
  public Commit find(String name) {
    throw new UnsupportedOperationException("That's step 3.");
  }

  /** Step 3: all files of a commit, with their texts. */
  @Transactional(readOnly = true)
  public Map<String, String> files(String name) {
    throw new UnsupportedOperationException("That's step 3.");
  }

  /** Step 4: how it got there, the newest commit first. */
  @Transactional(readOnly = true)
  public LogPage log(String name, int page, int size) {
    throw new UnsupportedOperationException("That's step 4.");
  }

  /** Step 6: what a commit has changed. */
  @Transactional(readOnly = true)
  public List<FileChange> changes(String name) {
    throw new UnsupportedOperationException("That's step 6.");
  }

  /** Step 7: all branches by their name. */
  @Transactional(readOnly = true)
  public List<BranchView> branches() {
    return List.of();
  }

  /** Step 7: a new branch that begins at a commit. */
  @Transactional
  public BranchView branch(String name, String at) {
    throw new UnsupportedOperationException("That's step 7.");
  }

  /** Step 7: brings what has happened on one branch into another. */
  @Transactional
  public Merged merge(String into, String from, String author, Instant madeAt) {
    throw new UnsupportedOperationException("That's step 7.");
  }
}
`,
}

export const SOLUTION = {
  'Hash.java': `/** The name that a thing gets from what's in it. */
class Hash {

  /** SHA-1 of the kind, a space, the number of bytes, a zero, and then the content itself. */
  static String of(String kind, byte[] content) {
    try {
      MessageDigest sha = MessageDigest.getInstance("SHA-1");
      sha.update((kind + " " + content.length + "\\0").getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(sha.digest(content));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
`,
  'Blob.java': `/** A text. Its hash is its name. */
@Entity
class Blob {
  @Id
  private String hash;
  private String text;

  protected Blob() {}

  Blob(String hash, String text) {
    this.hash = hash;
    this.text = text;
  }

  public String getHash() { return hash; }
  public String getText() { return text; }
}

interface BlobRepository extends JpaRepository<Blob, String> {}
`,
  'V1__texts.sql': `-- The table for Blob: hash and text.
CREATE TABLE blob (
  hash varchar(40) PRIMARY KEY,
  text varchar(100000) NOT NULL
);
`,
  'Tree.java': `/** All files at one moment. */
@Entity
class Tree {
  @Id
  private String hash;
  @OneToMany(mappedBy = "tree", cascade = CascadeType.ALL)
  private List<Entry> entries = new ArrayList<>();

  protected Tree() {}

  Tree(String hash) {
    this.hash = hash;
  }

  void add(String path, Blob blob) {
    entries.add(new Entry(this, path, blob));
  }

  public String getHash() { return hash; }
}

/** One file in a tree: its name, and which text it has. */
@Entity
class Entry {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;
  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  private Tree tree;
  private String path;
  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  private Blob blob;

  protected Entry() {}

  Entry(Tree tree, String path, Blob blob) {
    this.tree = tree;
    this.path = path;
    this.blob = blob;
  }

  public String getPath() { return path; }
  public Blob getBlob() { return blob; }
}

interface TreeRepository extends JpaRepository<Tree, String> {}

interface EntryRepository extends JpaRepository<Entry, Long> {
  List<Entry> findByTreeOrderByPath(Tree tree);

  @Query("SELECT e FROM Entry e JOIN FETCH e.blob WHERE e.tree = :tree ORDER BY e.path")
  List<Entry> withTexts(Tree tree);
}
`,
  'Commit.java': `/** Who has changed what, when and why. */
@Entity
@Table(name = "commits")
class Commit {
  @Id
  private String hash;
  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  private Tree tree;
  @ManyToOne(fetch = FetchType.LAZY)
  private Commit parent;
  @ManyToOne(fetch = FetchType.LAZY)
  private Commit merged;
  private String author;
  private String message;
  private Instant madeAt;

  protected Commit() {}

  Commit(Tree tree, Commit parent, Commit merged, String author, String message, Instant madeAt) {
    this.tree = tree;
    this.parent = parent;
    this.merged = merged;
    this.author = author;
    this.message = message;
    this.madeAt = madeAt;
    this.hash = Hash.of("commit", Format.commit(tree.getHash(), getParents(), author, madeAt, message));
  }

  /** The hashes of the commits before this one. The very first has none, and a merge has two. */
  List<String> getParents() {
    return Stream.of(parent, merged).filter(Objects::nonNull).map(Commit::getHash).toList();
  }

  public String getHash() { return hash; }
  public Tree getTree() { return tree; }
  public Commit getParent() { return parent; }
  public String getAuthor() { return author; }
  public String getMessage() { return message; }
  public Instant getMadeAt() { return madeAt; }
}

/** What others get to see of a commit. */
record CommitView(String hash, List<String> parents, String author, String message, Instant madeAt) {
  static CommitView of(Commit commit) {
    return new CommitView(commit.getHash(), commit.getParents(), commit.getAuthor(), commit.getMessage(), commit.getMadeAt());
  }
}

/** Only what you need to walk through the history. */
record Step(String hash, String parent, String merged, Instant madeAt) {
  List<String> parents() {
    return Stream.of(parent, merged).filter(Objects::nonNull).toList();
  }
}

interface CommitRepository extends JpaRepository<Commit, String> {
  List<Commit> findTop2ByHashStartingWith(String start);

  @Query("SELECT c.hash, c.parent.hash, c.merged.hash, c.madeAt FROM Commit c")
  List<Step> steps();
}
`,
  'Branch.java': `/** A name for the newest commit of a line. */
@Entity
class Branch {
  @Id
  private String name;
  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  private Commit head;

  protected Branch() {}

  Branch(String name, Commit head) {
    this.name = name;
    this.head = head;
  }

  void moveTo(Commit commit) {
    this.head = commit;
  }

  public String getName() { return name; }
  public Commit getHead() { return head; }
}

interface BranchRepository extends JpaRepository<Branch, String> {}
`,
  'V2__commits.sql': `-- The tables for Tree, Entry, Commit and Branch.
CREATE TABLE tree (
  hash varchar(40) PRIMARY KEY
);

CREATE TABLE entry (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  tree_hash varchar(40) NOT NULL REFERENCES tree,
  path varchar(255) NOT NULL,
  blob_hash varchar(40) NOT NULL REFERENCES blob,
  UNIQUE (tree_hash, path)
);

CREATE TABLE commits (
  hash varchar(40) PRIMARY KEY,
  tree_hash varchar(40) NOT NULL REFERENCES tree,
  parent_hash varchar(40) REFERENCES commits,
  author varchar(40) NOT NULL,
  message varchar(2000) NOT NULL,
  made_at timestamp with time zone NOT NULL
);

CREATE TABLE branch (
  name varchar(100) PRIMARY KEY,
  head_hash varchar(40) NOT NULL REFERENCES commits
);
`,
  'V3__merges.sql': `-- A merge has a second commit before it. All others have none.
ALTER TABLE commits ADD COLUMN merged_hash varchar(40) REFERENCES commits;
`,
  'Lines.java': `/** Finds out what has happened between two texts. */
class Lines {

  /** The lines of a text, each with its line break. Put together again, they're exactly the text. */
  static List<String> of(String text) {
    return text.isEmpty() ? List.of() : List.of(text.split("(?<=\\n)"));
  }

  /** What stayed, what went, and what is new, from top to bottom. */
  static List<Line> compare(List<String> before, List<String> after) {
    // Most changes are small. So first skip what's the same at both ends.
    int start = 0;
    while (start < before.size() && start < after.size() && before.get(start).equals(after.get(start))) {
      start++;
    }
    int end = 0;
    while (end < before.size() - start && end < after.size() - start
        && before.get(before.size() - 1 - end).equals(after.get(after.size() - 1 - end))) {
      end++;
    }
    List<Line> result = new ArrayList<>();
    before.subList(0, start).forEach(line -> result.add(new Line(Kind.SAME, line)));
    result.addAll(middle(before.subList(start, before.size() - end), after.subList(start, after.size() - end)));
    before.subList(before.size() - end, before.size()).forEach(line -> result.add(new Line(Kind.SAME, line)));
    return result;
  }

  private static List<Line> middle(List<String> before, List<String> after) {
    // same[i][j]: how many lines the two can still share, from line i here and line j there.
    int[][] same = new int[before.size() + 1][after.size() + 1];
    for (int i = before.size() - 1; i >= 0; i--) {
      for (int j = after.size() - 1; j >= 0; j--) {
        same[i][j] = before.get(i).equals(after.get(j)) ? same[i + 1][j + 1] + 1 : Math.max(same[i + 1][j], same[i][j + 1]);
      }
    }
    List<Line> result = new ArrayList<>();
    int i = 0;
    int j = 0;
    while (i < before.size() || j < after.size()) {
      if (i < before.size() && j < after.size() && before.get(i).equals(after.get(j))) {
        result.add(new Line(Kind.SAME, before.get(i)));
        i++;
        j++;
      } else if (j == after.size() || i < before.size() && same[i + 1][j] >= same[i][j + 1]) {
        result.add(new Line(Kind.GONE, before.get(i)));
        i++;
      } else {
        result.add(new Line(Kind.NEW, after.get(j)));
        j++;
      }
    }
    return result;
  }
}
`,
  'Merge.java': `/** Puts two changed texts together, if both come from the same one. */
class Merge {
  private final StringBuilder text = new StringBuilder();
  private boolean conflict = false;

  Merge(String base, String ours, String theirs, String into, String from) {
    List<String> o = Lines.of(base);
    List<String> a = Lines.of(ours);
    List<String> b = Lines.of(theirs);
    int[] inA = places(o, a);
    int[] inB = places(o, b);
    int i = 0;
    int x = 0;
    int y = 0;
    while (i < o.size() || x < a.size() || y < b.size()) {
      if (i < o.size() && inA[i] == x && inB[i] == y) {
        text.append(o.get(i));
        i++;
        x++;
        y++;
        continue;
      }
      // Something has changed here. It ends at the next line that all three have.
      int next = i;
      while (next < o.size() && (inA[next] < 0 || inB[next] < 0)) {
        next++;
      }
      int endA = next < o.size() ? inA[next] : a.size();
      int endB = next < o.size() ? inB[next] : b.size();
      add(o.subList(i, next), a.subList(x, endA), b.subList(y, endB), into, from);
      i = next;
      x = endA;
      y = endB;
    }
  }

  private void add(List<String> before, List<String> ours, List<String> theirs, String into, String from) {
    if (ours.equals(theirs) || theirs.equals(before)) {
      text.append(String.join("", ours));
    } else if (ours.equals(before)) {
      text.append(String.join("", theirs));
    } else {
      conflict = true;
      text.append("<<<<<<< " + into + "\\n" + closed(ours) + "=======\\n" + closed(theirs) + ">>>>>>> " + from + "\\n");
    }
  }

  /** The last line of a text may have no line break. In front of a marker it needs one. */
  private String closed(List<String> lines) {
    String all = String.join("", lines);
    return all.isEmpty() || all.endsWith("\\n") ? all : all + "\\n";
  }

  /** For each line of the old text, where it stands in the new one, or -1 if it's gone. */
  private static int[] places(List<String> before, List<String> after) {
    int[] places = new int[before.size()];
    int i = 0;
    int j = 0;
    for (Line line : Lines.compare(before, after)) {
      switch (line.kind()) {
        case SAME -> places[i++] = j++;
        case GONE -> places[i++] = -1;
        case NEW -> j++;
      }
    }
    return places;
  }

  String text() {
    return text.toString();
  }

  boolean conflict() {
    return conflict;
  }
}
`,
  'Twig.java': `/** Everything that your Git can do. The controller only passes it on. */
@Service
class Twig {
  private final BlobRepository blobs;
  private final TreeRepository trees;
  private final EntryRepository entries;
  private final CommitRepository commits;
  private final BranchRepository branches;

  Twig(BlobRepository blobs, TreeRepository trees, EntryRepository entries, CommitRepository commits, BranchRepository branches) {
    this.blobs = blobs;
    this.trees = trees;
    this.entries = entries;
    this.commits = commits;
    this.branches = branches;
  }

  @Transactional
  public String keep(String text) {
    String hash = hashOf(text);
    if (!blobs.existsById(hash)) {
      blobs.save(new Blob(hash, text));
    }
    return hash;
  }

  @Transactional(readOnly = true)
  public String text(String hash) {
    return blobs.findById(hash).map(Blob::getText).orElseThrow(() -> new NotFound("There's no text " + hash + "."));
  }

  @Transactional
  public Commit commit(String branch, String author, String message, Map<String, String> files, String merges, Instant madeAt) {
    Optional<Branch> known = branches.findById(branch);
    if (known.isEmpty() && commits.count() > 0) {
      throw new NotFound("There's no branch " + branch + ". Make it first.");
    }
    Commit parent = known.map(Branch::getHead).orElse(null);
    Commit merged = merges == null ? null : find(merges);
    Tree tree = treeOf(files);
    if (parent != null && merged == null && parent.getTree().getHash().equals(tree.getHash())) {
      throw new Refused("Nothing has changed since the last commit.");
    }
    Commit made = commits.save(new Commit(tree, parent, merged, author, message, madeAt));
    known.ifPresentOrElse(b -> b.moveTo(made), () -> branches.save(new Branch(branch, made)));
    return made;
  }

  @Transactional(readOnly = true)
  public Commit find(String name) {
    Optional<Branch> branch = branches.findById(name);
    if (branch.isPresent()) {
      return branch.get().getHead();
    }
    List<Commit> found = name.length() < 4 ? List.of() : commits.findTop2ByHashStartingWith(name);
    if (found.size() > 1) {
      throw new Refused("More than one commit begins with " + name + ". Give me a few more letters.");
    }
    return found.stream().findFirst().orElseThrow(() -> new NotFound("There's no branch and no commit " + name + "."));
  }

  @Transactional(readOnly = true)
  public Map<String, String> files(String name) {
    Map<String, String> files = new TreeMap<>();
    for (Entry entry : entries.withTexts(find(name).getTree())) {
      files.put(entry.getPath(), entry.getBlob().getText());
    }
    return files;
  }

  @Transactional(readOnly = true)
  public LogPage log(String name, int page, int size) {
    List<String> history = history(find(name).getHash());
    int from = (int) Math.min((long) page * size, history.size());
    List<String> wanted = history.subList(from, Math.min(from + size, history.size()));
    Map<String, Commit> found = new HashMap<>();
    commits.findAllById(wanted).forEach(c -> found.put(c.getHash(), c));
    List<CommitView> shown = wanted.stream().map(found::get).map(CommitView::of).toList();
    return new LogPage(shown, page, (history.size() + size - 1) / size, history.size());
  }

  /** Everything that led to a commit, itself included, the newest first. */
  private List<String> history(String start) {
    Map<String, Step> all = new HashMap<>();
    commits.steps().forEach(step -> all.put(step.hash(), step));
    Queue<Step> next = new PriorityQueue<>(Comparator.comparing(Step::madeAt).reversed());
    next.add(all.get(start));
    Set<String> found = new LinkedHashSet<>();
    while (!next.isEmpty()) {
      Step step = next.poll();
      if (found.add(step.hash())) {
        step.parents().forEach(parent -> next.add(all.get(parent)));
      }
    }
    return List.copyOf(found);
  }

  @Transactional(readOnly = true)
  public List<FileChange> changes(String name) {
    Commit commit = find(name);
    Map<String, String> before = commit.getParent() == null ? Map.of() : hashes(commit.getParent().getTree());
    Map<String, String> after = hashes(commit.getTree());
    Set<String> paths = new TreeSet<>(before.keySet());
    paths.addAll(after.keySet());
    paths.removeIf(path -> Objects.equals(before.get(path), after.get(path)));
    Set<String> wanted = new HashSet<>();
    for (String path : paths) {
      Stream.of(before.get(path), after.get(path)).filter(Objects::nonNull).forEach(wanted::add);
    }
    Map<String, String> texts = textsOf(wanted);
    return paths.stream().map(path -> new FileChange(path, Lines.compare(
        Lines.of(texts.getOrDefault(before.get(path), "")),
        Lines.of(texts.getOrDefault(after.get(path), ""))))).toList();
  }

  @Transactional(readOnly = true)
  public List<BranchView> branches() {
    return branches.findAll(Sort.by("name")).stream().map(b -> new BranchView(b.getName(), b.getHead().getHash())).toList();
  }

  @Transactional
  public BranchView branch(String name, String at) {
    if (branches.existsById(name)) {
      throw new Refused("There's a branch " + name + " already.");
    }
    Commit head = find(at);
    branches.save(new Branch(name, head));
    return new BranchView(name, head.getHash());
  }

  @Transactional
  public Merged merge(String into, String from, String author, Instant madeAt) {
    Branch branch = branches.findById(into).orElseThrow(() -> new NotFound("There's no branch " + into + "."));
    Commit ours = branch.getHead();
    Commit theirs = find(from);
    List<String> ourHistory = history(ours.getHash());
    List<String> theirHistory = history(theirs.getHash());
    if (ourHistory.contains(theirs.getHash())) {
      return new Merged(Outcome.UP_TO_DATE, CommitView.of(ours), Map.of());
    }
    if (theirHistory.contains(ours.getHash())) {
      branch.moveTo(theirs);
      return new Merged(Outcome.FORWARD, CommitView.of(theirs), Map.of());
    }
    Map<String, String> base = theirHistory.stream().filter(Set.copyOf(ourHistory)::contains).findFirst()
        .map(hash -> files(hash)).orElse(Map.of());
    Map<String, String> files = new TreeMap<>(files(into));
    Map<String, String> others = files(from);
    Map<String, String> conflicts = new TreeMap<>();
    Set<String> paths = new TreeSet<>(files.keySet());
    paths.addAll(others.keySet());
    for (String path : paths) {
      String was = base.get(path);
      String mine = files.get(path);
      String other = others.get(path);
      if (Objects.equals(mine, other) || Objects.equals(other, was)) {
        continue;
      }
      if (Objects.equals(mine, was)) {
        put(files, path, other);
      } else if (mine == null || other == null) {
        conflicts.put(path, mine == null ? other : mine);
      } else {
        Merge merge = new Merge(was == null ? "" : was, mine, other, into, from);
        (merge.conflict() ? conflicts : files).put(path, merge.text());
      }
    }
    if (!conflicts.isEmpty()) {
      return new Merged(Outcome.CONFLICT, null, conflicts);
    }
    Commit made = commits.save(new Commit(treeOf(files), ours, theirs, author, "Merge branch '" + from + "'", madeAt));
    branch.moveTo(made);
    return new Merged(Outcome.MERGED, CommitView.of(made), Map.of());
  }

  private static void put(Map<String, String> files, String path, String text) {
    if (text == null) {
      files.remove(path);
    } else {
      files.put(path, text);
    }
  }

  private static String hashOf(String text) {
    return Hash.of("blob", text.getBytes(StandardCharsets.UTF_8));
  }

  /** Which text each file of a tree has. No text is loaded for that. */
  private Map<String, String> hashes(Tree tree) {
    Map<String, String> hashes = new TreeMap<>();
    entries.findByTreeOrderByPath(tree).forEach(e -> hashes.put(e.getPath(), e.getBlob().getHash()));
    return hashes;
  }

  private Map<String, String> textsOf(Set<String> hashes) {
    Map<String, String> texts = new HashMap<>();
    blobs.findAllById(hashes).forEach(blob -> texts.put(blob.getHash(), blob.getText()));
    return texts;
  }

  /** The tree with these files. If there was one just like it before, it's that one. */
  private Tree treeOf(Map<String, String> files) {
    SortedMap<String, String> hashes = new TreeMap<>();
    Map<String, String> texts = new HashMap<>();
    files.forEach((path, text) -> {
      hashes.put(path, hashOf(text));
      texts.put(hashOf(text), text);
    });
    String hash = Hash.of("tree", Format.tree(hashes));
    return trees.findById(hash).orElseGet(() -> {
      Map<String, Blob> known = new HashMap<>();
      blobs.findAllById(texts.keySet()).forEach(blob -> known.put(blob.getHash(), blob));
      Tree tree = new Tree(hash);
      hashes.forEach((path, h) -> tree.add(path, known.computeIfAbsent(h, x -> blobs.save(new Blob(h, texts.get(h))))));
      return trees.save(tree);
    });
  }
}
`,
}
