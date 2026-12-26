import { Link } from 'react-router-dom'

export default function Privacy() {
  return (
    <article className="prose">
      <h1>Privacy</h1>
      <p>You can play all of CodeSage without an account. There are no ads, and we don’t sell or share your data for marketing.</p>

      <h2>If you play without signing in</h2>
      <p>Your progress stays in your browser. It isn’t sent to us.</p>

      <h2>If you sign in with Google</h2>
      <p>Google tells us who you are. From that, we keep:</p>
      <ul>
        <li>Google’s ID for you, so we recognise you next time</li>
        <li>your first name, to greet you</li>
        <li>your progress: stops, stars, XP, coins, streak, stamps, train, game scores, and the code you wrote in each stop</li>
        <li>when your account was made and last saved</li>
      </ul>
      <p>Google also sends your email address and picture. We don’t keep them. Google’s sign-in script loads only when you open the sign-in ticket.</p>
      <p>Signing in sets two cookies. One proves it’s you, and the other tells the page that you’re signed in. They last 180 days, or until you sign out. We don’t use any other cookies.</p>

      <h2>If you ask Sage for help</h2>
      <p>The code in your editor and the task go to our tutor server, and from there to Groq, the company that runs the AI model. We don’t send your name or anything else from your account.</p>

      <h2>Where it’s kept</h2>
      <p>The site runs on Vercel, the tutor on Render, and accounts are in a Neon Postgres database. Like most hosts, they keep technical logs for a while, such as IP addresses.</p>

      <h2>Removing your data</h2>
      <p>You can erase your progress or delete your account in the <Link to="/logbook#account">logbook</Link>. Deleting your account removes it from the database straight away. The database host’s own backups may hold a copy for a short time after that.</p>
      <p>Questions? <a href="https://github.com/gaarvv/codesage/issues">Open an issue on GitHub</a>. Issues are public, so leave out anything private.</p>
    </article>
  )
}
