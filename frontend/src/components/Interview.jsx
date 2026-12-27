import { Rich } from './Bits.jsx'
import Owl from './Owl.jsx'

/** What an interviewer asks once the code works, with short answers. */
const Interview = ({ questions }) => (
  <>
    <div className="sage-story"><Owl size={76} /><p className="bubble">In an interview, the questions start once your code works. Give your own answer out loud first, and then look at mine.</p></div>
    <ul className="interview">
      {questions.map(([question, answer]) => <li key={question}><details><summary><Rich>{question}</Rich></summary><p><Rich>{answer}</Rich></p></details></li>)}
    </ul>
  </>
)

export default Interview
