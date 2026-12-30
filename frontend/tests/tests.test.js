import { describe, expect, it } from 'vitest'
import heard from './spring-boot/test-answers.json'
import { differences } from './spring-boot/suites.mjs'
import { TESTS } from './spring-boot/test-probes.mjs'
import { startApp } from '../src/engine/spring/app.js'
import { dependencies, javaFile } from '../src/export/spring.js'

describe('A learner’s own tests end as they do with real JUnit, Mockito, MockMvc and AssertJ', () => {
  for (const t of TESTS) it(t.name, () => expect(differences(t, heard[t.name])).toEqual([]))
})

const FARES = `interface Fares { int of(String city); void close(); }
@RestController class FareController {
  private final Fares fares;
  FareController(Fares fares) { this.fares = fares; }
  @GetMapping("/fares/{city}") int one(@PathVariable String city) { return fares.of(city); }
}
`
const results = code => startApp(FARES + code).runTests()
const first = code => { const [r] = results(code); return r.ok ? 'passes' : `${r.message}${r.error.obj?.hint ? ` | ${r.error.obj.hint}` : ''}` }
const refused = code => { try { startApp(FARES + code); return 'started' } catch (e) { return `${e.message} | ${e.hint}` } }

describe('Help with a test', () => {
  it('names what a web test is missing, and what to write', () => {
    expect(first('@Service class TownFares implements Fares { public int of(String c) { return 1; } public void close() { } } @WebMvcTest(FareController.class) class ATest { @Autowired MockMvc mvc; @Test void one() { } }')).toMatch(/Failed to load ApplicationContext.*FareController needs a Fares, but Spring has no bean of that type.*@MockitoBean/)
  })
  it('names a field that Spring can’t fill', () => {
    expect(first('@Service class S implements Fares { public int of(String c) { return 1; } public void close() { } } @SpringBootTest class ATest { @Autowired MockMvc mvc; @Test void one() { } }')).toMatch(/Unsatisfied dependency expressed through field 'mvc'.*@AutoConfigureMockMvc/)
  })
  it('refuses an answer of the wrong type before anything runs', () => {
    expect(refused('class ATest { @Test void one() { Fares fares = mock(Fares.class); when(fares.of("Rye")).thenReturn("six"); } }')).toMatch(/String.*int|Integer/)
    expect(refused('class ATest { @Test void one() { Fares fares = mock(Fares.class); when(fares.close()).thenReturn(1); } }')).toMatch(/void/)
  })
  it('wants the exceptions of perform() declared', () => {
    expect(refused('@WebMvcTest class ATest { @Autowired MockMvc mvc; @MockitoBean Fares fares; @Test void one() { mvc.perform(get("/fares/Rye")).andExpect(status().isOk()); } }')).toMatch(/Exception/)
  })
  it('knows the short names only in tests', () => {
    expect(refused('class Desk { void go() { status(); } }')).toMatch(/There is no method called status\(\) here/)
  })
})

describe('A test to take home', () => {
  const file = javaFile('FareControllerTest.java', `@WebMvcTest(FareController.class)
class FareControllerTest {
  @Autowired private MockMvc mvc;
  @MockitoBean private Fares fares;
  @Test
  void one() throws Exception {
    when(fares.of(any())).thenReturn(600);
    ask("/fares/Rye").andExpect(status().isOk()).andExpect(jsonPath("$").value(600));
    assertThat(fares.of("Rye")).isEqualTo(600);
    verify(fares, times(2)).of("Rye"); // print() isn't called
  }
  private ResultActions ask(String url) throws Exception { return mvc.perform(get(url).with(csrf())); }
}`, new Set(['Fares', 'FareController', 'FareControllerTest']), 'com.example.fares')
  it('has its imports, also the static ones', () => {
    expect(file.match(/^import .*;$/gm)).toEqual([
      'import org.junit.jupiter.api.Test;', 'import org.springframework.beans.factory.annotation.Autowired;', 'import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;', 'import org.springframework.test.context.bean.override.mockito.MockitoBean;', 'import org.springframework.test.web.servlet.MockMvc;', 'import org.springframework.test.web.servlet.ResultActions;',
      'import static org.assertj.core.api.Assertions.assertThat;', 'import static org.mockito.ArgumentMatchers.any;', 'import static org.mockito.Mockito.times;', 'import static org.mockito.Mockito.verify;', 'import static org.mockito.Mockito.when;', 'import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;', 'import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;', 'import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;', 'import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;',
    ])
  })
  it('brings the parts of Spring that it needs, for tests only', () => {
    expect(dependencies(file, false)).toMatch(/starter-webmvc-test<\/artifactId>\n +<scope>test/)
    expect(dependencies(file, false)).toMatch(/starter-security-test<\/artifactId>\n +<scope>test/)
    expect(dependencies(file, false)).not.toMatch(/data-jpa/)
  })
  it('leaves the methods of the learner alone', () => {
    expect(javaFile('ATest.java', 'class ATest { @Test void a() { user("Ada"); } private String user(String n) { return n; } }', new Set(['ATest']), 'x')).not.toMatch(/static/)
  })
})
