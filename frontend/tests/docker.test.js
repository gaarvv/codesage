// The small Docker of the lessons. tests/docker/compare.mjs compares it with a real one.
import { describe, expect, it } from 'vitest'
import { createDocker, readDockerfile } from '../src/engine/docker.js'
import * as spring from '../src/engine/springEngine.js'

const GOOD = `# Two stages: one builds, the other one runs.
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
RUN mvn -B dependency:go-offline
COPY src src
RUN mvn -B package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system harbour
COPY --from=build /build/target/app.jar .
USER harbour
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", \\
  "-jar", "app.jar"]
`
const refusal = text => { try { createDocker(text).build().run(); return null } catch (e) { return [e.message, e.line, e.hint] } }

describe('a small Docker', () => {
  it('reads stages, and lines that go on', () => {
    const [first, second] = readDockerfile(GOOD)
    expect([first.name, first.steps.length, second.steps.at(-1).list, second.steps.at(-1).line]).toEqual(['build', 5, ['java', '-XX:MaxRAMPercentage=75', '-jar', 'app.jar'], 14])
  })
  it('only builds again what comes after a change', () => {
    const docker = createDocker(GOOD)
    expect(docker.build().seconds).toBeGreaterThan(100)
    expect(docker.change('src/main/java/App.java').again.map(s => s.text)).toEqual(['COPY src src', 'RUN mvn -B package', 'COPY --from=build /build/target/app.jar .'])
    expect(docker.change('README.md').seconds).toBe(0)
    expect(docker.change('pom.xml').again).toHaveLength(5)
  })
  it('knows what’s in the image, and who runs it', () => {
    const image = createDocker(GOOD).build()
    expect([image.has('mvn'), image.finds('src'), image.finds('app.jar'), image.size]).toEqual([false, false, true, 488])
    const box = image.run({ memory: 1000 })
    expect([box.user, box.heap, box.stop()]).toEqual(['harbour', 750, { seconds: 0.3, code: 143, finished: true }])
  })
  it('says what’s wrong, and in which line', () => {
    expect(refusal('FROM eclipse-temurin:21-jre\nCOPPY a b')).toEqual(['unknown instruction: COPPY', 2, 'Did you mean COPY?'])
    expect(refusal('FROM eclipse-temurin:21-jre\nRUN mvn package')[2]).toMatch(/There is no Maven/)
    expect(refusal(GOOD.replace('COPY src src', 'COPY src .'))[2]).toMatch(/COPY src src/)
    expect(refusal(GOOD.replace('RUN useradd --system harbour\n', ''))[0]).toMatch(/unable to find user harbour/)
    expect(refusal(GOOD.replace('/app\n', '/other\n').replace('COPY --from=build /build/target/app.jar .', 'COPY --from=build /build/target/app.jar /app/'))[0]).toBe('Error: Unable to access jarfile app.jar')
    expect(refusal(GOOD.replace('AS build', ''))[2]).toMatch(/no stage called build/)
  })
  it('checks a lesson, and leads to the line', async () => {
    const level = { file: 'Dockerfile', tests: [{ name: 'Small', run: ({ docker, assert }) => assert.ok(docker.build().size < 600, 'The image is too big') }, { name: 'Runs', run: ({ docker }) => docker.build().run() }] }
    expect(await spring.grade({ level, code: GOOD })).toMatchObject({ ok: true, tests: [{ trace: [{ call: 'docker build .' }] }, {}] })
    const late = await spring.grade({ level, code: GOOD.replace('"app.jar"]', '"ap.jar"]') })
    expect(late.tests[1]).toMatchObject({ ok: false, spot: { file: 'Dockerfile', line: 14 } })
    expect((await spring.grade({ level, code: 'FROM nowhere' })).error).toMatchObject({ line: 1, file: 'Dockerfile' })
    expect((await spring.run({ level, code: GOOD })).logs.at(-1).text).toBe('Done in 120 s. The image has 488 MB.')
  })
})
