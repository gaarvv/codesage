import { Link } from 'react-router-dom'
import { TURNSTILE_SITE_KEY } from '../config.js'

export default function Privacy() {
  return (
    <article className="prose">
      <h1>Privacy</h1>
      <p>You can play all of CodeSage without an account. There are no ads, and we don’t sell or share your data for marketing.</p>

      <h2>If you play without signing in</h2>
      <p>Your progress stays in your browser. It isn’t sent to us.</p>

      <h2>Counting visits</h2>
      <p>We want to know which pages people use, so we count visits with <a href="https://vercel.com/docs/analytics/privacy-policy">Vercel Web Analytics</a>. For each page you open, it gets the page’s address, the site that brought you here, your country, and which kind of device, browser and system you use. It doesn’t get your name, your progress or your code, and it sets no cookies. To count you once and not ten times, Vercel works out a code from your request, and throws it away after a day.</p>

      <h2>If you sign in with Google</h2>
      <p>Google tells us who you are. From that, we keep:</p>
      <ul>
        <li>Google’s ID for you, so we recognise you next time</li>
        <li>your first name, to greet you</li>
        <li>your progress: lessons, stars, build and test scores, XP, coins, streak, stamps, train and game scores</li>
        <li>the code you wrote in lessons, and the files of your projects</li>
        <li>which GitHub repositories you uploaded them to, if you did</li>
        <li>when your account was made and last saved</li>
      </ul>
      <p>Google also sends your email address and picture. We don’t keep them. Google’s sign-in script loads only when you open the sign-in ticket.</p>
      <p>Signing in sets two cookies. One proves it’s you, and the other tells the page that you’re signed in. They last 180 days, or until you sign out.</p>

      <h2>If you connect GitHub</h2>
      <p>This is only for uploading a project, and works without a CodeSage account. On GitHub, you choose which repositories CodeSage may use. We then create the repository you ask for, and put your project’s files into it. We only do that when you press the button.</p>
      <p>GitHub gives us a key for this. We don’t store it. It stays in an encrypted cookie in your browser, which is deleted after 8 hours at most, or when you disconnect. A second cookie protects the way to GitHub and back, for up to 30 minutes. To take away CodeSage’s access completely, open <a href="https://github.com/settings/installations">your GitHub settings</a> and uninstall it there.</p>
      <p>These are all the cookies we use.</p>

      <h2>If you ask Sage for help</h2>
      <p>The code in your editor and the task go to our tutor server, and from there to Groq, the company that runs the AI model. We don’t send your name or anything else from your account.</p>
      <p>So that Sage has time for everyone, the tutor server counts how many questions come from each internet address. It keeps that in memory for a day at most, and never saves it.</p>
      {TURNSTILE_SITE_KEY && <p>Before Sage answers, Cloudflare Turnstile checks that you’re a person. For that, Cloudflare gets your internet address and technical details of your browser, but not your code. It loads only when you ask Sage. Cloudflare explains <a href="https://www.cloudflare.com/turnstile-privacy-policy/">what it does with them</a>.</p>}

      <h2>Where it’s kept</h2>
      <p>The site runs on Vercel, the tutor on Render, and accounts are in a Neon Postgres database. Like most hosts, they keep technical logs for a while, such as IP addresses.</p>

      <h2>Removing your data</h2>
      <p>You can erase your progress or delete your account on <Link to="/profile#account">your profile page</Link>. Deleting your account removes it from the database straight away. Repositories on GitHub are yours, so they stay until you delete them there. The database host’s own backups may hold a copy for a short time after that.</p>
      <p>Questions? <a href="https://github.com/gaarvv/codesage/issues">Open an issue on GitHub</a>. Issues are public, so leave out anything private.</p>
    </article>
  )
}
