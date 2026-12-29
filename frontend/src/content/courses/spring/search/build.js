// The build of module 1: a search engine, from a text cut into words to a list of the best pages.
import { asks, careful, gives, step, tidy, works } from '../../../checks.js'
import { file } from '../parts.js'
import LIBRARY from './library.js'
import page from './page.js'

const LITTLE = [
  { title: 'Trains', text: 'A train runs on rails. The train is loud.' },
  { title: 'Ships', text: 'A ship carries a train over the water.' },
  { title: 'Tea', text: 'Tea is hot water with leaves.' },
]
const LONG = [{ title: 'The night train', text: 'It was late when the old man reached the station. He asked for the night train, and nobody knew it. Then a lamp came around the bend, very slowly, and the doors opened without a sound.' }]
const MANY = Array.from({ length: 12 }, (_, i) => ({ title: `Page ${String(i + 1).padStart(2, '0')}`, text: 'All of them are about cheese.' }))

const fill = pages => ['PUT /api/library', { send: pages, status: 204 }]
const query = text => encodeURIComponent(text)
const cuts = (name, text, words) => gives(name, `GET /api/words?text=${query(text)}`, words)
/** Which pages the index has for a word. */
const stands = (name, ...pairs) => asks(name, fill(LITTLE), ...pairs.map(([word, titles]) => [`GET /api/index?word=${word}`, { body: titles }]))
const scores = (name, ...triples) => asks(name, fill(LITTLE), ...triples.map(([number, question, score]) => [`GET /api/score?page=${number}&q=${query(question)}`, { body: score }]))
const finds = (name, pages, ...pairs) => asks(name, pages && fill(pages), ...pairs.map(([question, titles]) => [`GET /api/search?q=${query(question)}`, { that: ({ body }) => { const got = body.hits.map(h => h.title); return JSON.stringify(got) === JSON.stringify(titles) ? null : `“${question}” should find ${titles.length ? titles.join(', ') : 'nothing'}, in this order, but found ${got.length ? got.join(', ') : 'nothing'}.` } }]))
const shows = (name, ...triples) => asks(name, fill(LONG), ...triples.map(([question, text]) => [`GET /api/snippet?page=0&q=${query(question)}`, { body: { text } }]))
const suggests = (name, ...pairs) => asks(name, fill(LITTLE), ...pairs.map(([start, words]) => [`GET /api/suggest?q=${query(start)}`, { body: words }]))

export default {
  page,
  intro: 'You type a word, and a search engine finds it in billions of pages before your finger has left the key. It doesn’t read them all that fast. It read them long before you asked, and wrote down where every word stands. You’re about to build one of those. By the end, you can put your own notes in and find anything in them.',
  steps: [
    'Cut a text into words. In `Words.java`, `in(text)` gives a list of the words in small letters, without commas or full stops: `Fast trains, fast!` becomes `fast`, `trains`, `fast`.',
    'Write down where every word stands. In `Index.java`, `of(pages)` gives a map from each word to the pages it stands on, in the title or in the text. A page is listed once, however often it has the word.',
    'Which page is better? In `Ranking.java`, `score(page, words)` gives 1 point each time one of the words stands in the text, and 5 points each time one stands in the title.',
    'Put it together. In `Search.java`, `find(question, index)` cuts the question into words, collects every page that has at least one of them, and gives back the 10 best. Pages with the same score go by title.',
    'Show why a page was found. In `Snippet.java`, `of(text, words)` gives a piece of the text: up to 4 words before the first one that was searched for, that word, and up to 11 after it. Put `… ` in front and ` …` behind where something was left out. If none of the words is in there, begin at the start of the text.',
    'Finish other people’s words. In `Suggest.java`, `words(start, index)` gives up to 5 words that begin like that. Those on the most pages come first, and equal ones go by the alphabet.',
  ],
  // How to go about each step, for those who ask.
  tips: [
    '`text.toLowerCase().split("[^a-z0-9]+")` cuts wherever something stands that isn’t a letter or a digit. Look closely at what comes out when a text begins with a quotation mark.',
    '`index.computeIfAbsent(word, w -> new ArrayList<>())` gives you the list of a word. If there is none yet, it puts an empty one there first.',
    'You have `Words.in` already. Use it for the text and for the title.',
    'A `Set<Page> found = new HashSet<>()` keeps every page once, and `found.addAll(…)` puts a whole list in. To sort by two things, sort twice: first by title with `sorted(Comparator.comparing(Page::title))`, then by score. The second sort leaves equal pages in the order they were in.',
    '`List.of(text.split(" "))` keeps the commas and full stops, which is what people want to read. `subList(from, to)` cuts a piece out of a list, and `String.join(" ", piece)` makes it a text again.',
    '`index.keySet().stream()` runs through all the words. The rest is a filter, two sorts and a `limit(5)`.',
  ],
  adds: {
    'Words.java': 'class Words {\n\n  static List<String> in(String text) {\n    return List.of();\n  }\n}\n',
    'Index.java': 'class Index {\n\n  static Map<String, List<Page>> of(List<Page> pages) {\n    return Map.of();\n  }\n}\n',
    'Ranking.java': 'class Ranking {\n\n  static int score(Page page, List<String> words) {\n    return 0;\n  }\n}\n',
    'Search.java': 'class Search {\n\n  static List<Page> find(String question, Map<String, List<Page>> index) {\n    return List.of();\n  }\n}\n',
    'Snippet.java': 'class Snippet {\n\n  static String of(String text, List<String> words) {\n    return text;\n  }\n}\n',
    'Suggest.java': 'class Suggest {\n\n  static List<String> words(String start, Map<String, List<Page>> index) {\n    return List.of();\n  }\n}\n',
  },
  given: [
    file('Page.java', '/** Something that can be found. */\nrecord Page(String title, String text) {}\n'),
    file('SearchDesk.java', `/** Passes questions from the web page to your search engine. It keeps the pages, and makes a new index when one is added. */
@RestController
@RequestMapping("/api")
class SearchDesk {
  private List<Page> pages = Library.PAGES;
  private Map<String, List<Page>> index = Index.of(pages);

  record Word(String word, int pages) {}
  record Hit(int page, String title, String snippet, int score) {}
  record Answer(List<Word> words, List<Hit> hits, int pages, int knows) {}

  @GetMapping("/search")
  Answer search(@RequestParam String q) {
    List<String> words = Words.in(q);
    List<Hit> hits = Search.find(q, index).stream()
        .map(page -> new Hit(pages.indexOf(page), page.title(), Snippet.of(page.text(), words), Ranking.score(page, words)))
        .toList();
    return new Answer(words.stream().distinct().map(w -> new Word(w, at(w).size())).toList(), hits, pages.size(), index.size());
  }

  @GetMapping("/suggest")
  List<String> suggest(@RequestParam String q) {
    return Suggest.words(q, index);
  }

  @GetMapping("/pages")
  List<String> titles() {
    return pages.stream().map(Page::title).toList();
  }

  @GetMapping("/pages/{number}")
  Page read(@PathVariable int number) {
    return pages.get(number);
  }

  @PostMapping("/pages")
  @ResponseStatus(HttpStatus.CREATED)
  void add(@RequestBody Page page) {
    List<Page> more = new ArrayList<>(pages);
    more.add(page);
    fill(more);
  }

  /** Puts a whole new library in. */
  @PutMapping("/library")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void fill(@RequestBody List<Page> all) {
    pages = List.copyOf(all);
    index = Index.of(pages);
  }

  // One step at a time, to look inside.

  @GetMapping("/words")
  List<String> words(@RequestParam String text) {
    return Words.in(text);
  }

  @GetMapping("/index")
  List<String> at(@RequestParam String word) {
    return index.getOrDefault(word, List.of()).stream().map(Page::title).toList();
  }

  @GetMapping("/score")
  int score(@RequestParam int page, @RequestParam String q) {
    return Ranking.score(pages.get(page), Words.in(q));
  }

  @GetMapping("/snippet")
  Map<String, String> snippet(@RequestParam int page, @RequestParam String q) {
    return Map.of("text", Snippet.of(pages.get(page).text(), Words.in(q)));
  }
}
`),
    file('Library.java', LIBRARY),
  ],
  solution: {
    'Words.java': `class Words {

  static List<String> in(String text) {
    List<String> words = new ArrayList<>();
    for (String word : text.toLowerCase().split("[^a-z0-9]+")) {
      if (!word.isEmpty()) {
        words.add(word);
      }
    }
    return words;
  }
}
`,
    'Index.java': `class Index {

  static Map<String, List<Page>> of(List<Page> pages) {
    Map<String, List<Page>> index = new HashMap<>();
    for (Page page : pages) {
      for (String word : Words.in(page.title() + " " + page.text())) {
        List<Page> found = index.computeIfAbsent(word, w -> new ArrayList<>());
        if (!found.contains(page)) {
          found.add(page);
        }
      }
    }
    return index;
  }
}
`,
    'Ranking.java': `class Ranking {

  static final int IN_TEXT = 1;
  static final int IN_TITLE = 5;

  static int score(Page page, List<String> words) {
    return count(page.text(), words) * IN_TEXT + count(page.title(), words) * IN_TITLE;
  }

  static int count(String text, List<String> words) {
    int count = 0;
    for (String word : Words.in(text)) {
      if (words.contains(word)) {
        count++;
      }
    }
    return count;
  }
}
`,
    'Search.java': `class Search {

  static final int MOST = 10;

  static List<Page> find(String question, Map<String, List<Page>> index) {
    List<String> words = Words.in(question);
    Set<Page> found = new HashSet<>();
    for (String word : words) {
      found.addAll(index.getOrDefault(word, List.of()));
    }
    return found.stream()
        .sorted(Comparator.comparing(Page::title))
        .sorted(Comparator.comparing(page -> -Ranking.score(page, words)))
        .limit(MOST)
        .toList();
  }
}
`,
    'Snippet.java': `class Snippet {

  static final int BEFORE = 4;
  static final int AFTER = 11;

  static String of(String text, List<String> words) {
    List<String> parts = List.of(text.split(" "));
    int hit = firstHit(parts, words);
    int from = Math.max(0, hit - BEFORE);
    int to = Math.min(parts.size(), hit + 1 + AFTER);

    String piece = String.join(" ", parts.subList(from, to));
    if (from > 0) {
      piece = "… " + piece;
    }
    if (to < parts.size()) {
      piece = piece + " …";
    }
    return piece;
  }

  static int firstHit(List<String> parts, List<String> words) {
    for (int i = 0; i < parts.size(); i++) {
      for (String word : Words.in(parts.get(i))) {
        if (words.contains(word)) {
          return i;
        }
      }
    }
    return 0;
  }
}
`,
    'Suggest.java': `class Suggest {

  static final int MOST = 5;

  static List<String> words(String start, Map<String, List<Page>> index) {
    String begin = start.strip().toLowerCase();
    if (begin.isEmpty()) {
      return List.of();
    }
    return index.keySet().stream()
        .filter(word -> word.startsWith(begin))
        .sorted()
        .sorted(Comparator.comparing(word -> -index.get(word).size()))
        .limit(MOST)
        .toList();
  }
}
`,
  },
  checks: [
    ...step(1,
      ...works(
        cuts('A text becomes a list of words in small letters', 'Fast trains, fast!', ['fast', 'trains', 'fast']),
        cuts('Numbers are words too', 'Train 12 to Calder: 9.45', ['train', '12', 'to', 'calder', '9', '45']),
      ),
      ...careful(
        cuts('A text that begins with a sign has no empty word', '“Stop!”, said Ann.', ['stop', 'said', 'ann']),
        cuts('A text without any words gives an empty list', '?!', []),
      ),
    ),
    ...step(2,
      ...works(
        stands('The index knows which pages a word is on', ['train', ['Trains', 'Ships']], ['water', ['Ships', 'Tea']], ['leaves', ['Tea']]),
        stands('Words of the title are in there too', ['ships', ['Ships']], ['trains', ['Trains']]),
      ),
      ...careful(stands('A page is listed once, even if it has the word twice', ['a', ['Trains', 'Ships']], ['tea', ['Tea']])),
    ),
    ...step(3, ...works(
      scores('Each time a word is in the text, that’s 1 point', [0, 'train', 2], [0, 'train rails', 3], [1, 'tea', 0]),
      scores('A word in the title is worth 5', [0, 'trains', 5], [2, 'tea water', 7]),
    )),
    ...step(4,
      ...works(
        finds('The best page comes first', LITTLE, ['train', ['Trains', 'Ships']], ['tea train', ['Tea', 'Trains', 'Ships']]),
        finds('Pages with the same score go by title', LITTLE, ['water', ['Ships', 'Tea']], ['water train', ['Ships', 'Trains', 'Tea']]),
        finds('There are 10 pages at most', MANY, ['cheese', MANY.slice(0, 10).map(p => p.title)]),
      ),
      ...careful(
        finds('An unknown word does no harm', LITTLE, ['purple train', ['Trains', 'Ships']], ['purple', []]),
        finds('The same word twice finds each page once, and nothing finds nothing', LITTLE, ['Train train TRAIN', ['Trains', 'Ships']], ['', []]),
      ),
    ),
    ...step(5,
      ...works(
        shows('The piece begins 4 words before the first hit', ['lamp', '… knew it. Then a lamp came around the bend, very slowly, and the doors opened without …'], ['sound', '… doors opened without a sound.']),
        shows('At the start of the text, there’s nothing to leave out in front', ['late', 'It was late when the old man reached the station. He asked for the …']),
      ),
      ...careful(shows('If the word is only in the title, the text begins at the start', ['purple', 'It was late when the old man reached the station. He asked …'])),
    ),
    ...step(6,
      ...works(
        suggests('The word on the most pages comes first', ['t', ['the', 'train', 'tea', 'trains']], ['tr', ['train', 'trains']]),
        asks('There are 5 suggestions at most', ['GET /api/suggest?q=s', { that: ({ body }) => (Array.isArray(body) && body.length === 5 ? null : `There are many words with s, so there should be 5 suggestions, not ${body?.length}.`) }]),
      ),
      ...careful(suggests('Capital letters are fine, and nothing typed means nothing to suggest', ['TR', ['train', 'trains']], ['', []])),
    ),
    ...tidy(
      ['Only `Words` knows how to cut a text', (_, files) => ['Index.java', 'Search.java', 'Ranking.java'].every(f => /Words\.in\(/.test(files[f] ?? '')) && !/toLowerCase|\[\^/.test(`${files['Index.java']}${files['Search.java']}${files['Ranking.java']}`), 'If `Index` and `Search` cut texts in ways of their own, a word can be in one and not in the other. Use `Words.in` in both.'],
      ['The search asks the index instead of reading every page', (_, files) => /index\s*\.\s*get/.test(files['Search.java'] ?? ''), 'That’s what the index is for: `index.getOrDefault(word, List.of())` has the right pages at once.'],
      ['The numbers have names', (_, files) => /static\s+final\s+int/.test(Object.values(files).join('\n')), 'Give the 5 points and the 10 pages a name, such as `static final int MOST = 10;`. Then the next reader knows what they are.'],
    ),
  ],
  hints: [
    'Work from top to bottom, and check after every step. “Look inside” on the page shows what your classes say.',
    '`split` gives an empty first word when the text begins with a sign. Skip words where `word.isEmpty()`.',
    'For the snippet, find the place of the first hit with a loop that counts: `for (int i = 0; i < parts.size(); i++)`. Then `Math.max(0, hit - 4)` and `Math.min(parts.size(), hit + 12)` keep you inside the list.',
  ],
  takeaway: 'You’ve built the heart of every search engine: an inverted index. Lucene, which runs inside Elasticsearch, does the same with better rankings and files on a disk.',
  ideas: [
    'Search for “trains” and find “train” as well: cut the s from the end of long words, in `Words` only.',
    'Rare words should count for more than “the”. Divide the points of a word by the number of pages it’s on. That’s the idea behind TF-IDF.',
    'Did you mean …? Suggest the word that’s one letter away when nothing was found.',
  ],
  interview: [
    ['How can a search engine search billions of pages in a fraction of a second?', 'It doesn’t search them. It builds an inverted index beforehand: a map from each word to the pages it stands on. A question is then a handful of lookups in that map, and only the pages that come out have to be ranked.'],
    ['Why must the question be cut into words by the same code as the pages?', 'Because the index only knows words in the form that code produced. If pages are stored in small letters and the question isn’t, “Moon” finds nothing. In real systems this is called the analyser, and using a different one for each side is a classic bug.'],
    ['What’s the price of an index?', 'Memory, and work whenever a page changes. This one builds everything again for each new page, which is fine for hundreds. With millions you’d add only the new page’s words, and write the index to disk.'],
    ['Why a HashMap and not a list of words?', 'In a list you’d compare word after word, so the search takes longer the more words there are. A HashMap works out where the word must be, and looks there. It takes about as long for a hundred words as for a hundred million.'],
    ['How would you make the ranking better?', 'Count rare words for more than common ones, and don’t let long pages win just because they’re long. That’s what TF-IDF and BM25 do. Beyond the text, big engines look at who links to a page, and at what people click.'],
  ],
  home: [file('SearchTest.java', `class SearchTest {
  private final Page trains = new Page("Trains", "A train runs on rails. The train is loud.");
  private final Page ships = new Page("Ships", "A ship carries a train over the water.");
  private final Map<String, List<Page>> index = Index.of(List.of(trains, ships));

  @Test
  void aTextIsCutIntoWords() {
    assertEquals(List.of("fast", "trains", "fast"), Words.in("Fast trains, fast!"));
    assertEquals(List.of("stop"), Words.in("“Stop!”"));
  }

  @Test
  void theIndexListsEveryPageOnce() {
    assertEquals(List.of(trains, ships), index.get("train"));
    assertEquals(List.of(ships), index.get("water"));
  }

  @Test
  void aWordInTheTitleCountsForMore() {
    assertEquals(2, Ranking.score(trains, List.of("train")));
    assertEquals(5, Ranking.score(trains, List.of("trains")));
  }

  @Test
  void theBestPageComesFirst() {
    assertEquals(List.of(trains, ships), Search.find("train", index));
    assertEquals(List.of(), Search.find("purple", index));
  }

  @Test
  void aSnippetShowsWhereTheWordIs() {
    assertEquals("A ship carries a train over the water.", Snippet.of(ships.text(), List.of("train")));
  }

  @Test
  void wordsAreFinishedForYou() {
    assertEquals(List.of("train", "trains"), Suggest.words("tr", index));
  }
}
`)],
}
