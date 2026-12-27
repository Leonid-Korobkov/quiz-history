'use strict'
import { quiz } from './questions.js'

const $ = id => document.getElementById(id)
const screens = [$('start-screen'), $('question-screen'), $('result-screen')]
const form = $('answer-form')
const audio = $('timer-audio')
const progress = $('progress')
const timeLabel = $('time-left')
const timeBox = $('timer')
const secondsPerQuestion = 30
const shortTitles = ['Послевоенное восстановление', 'Сталин и его окружение', 'Реформы Хрущёва']
const letters = ['А', 'Б', 'В', 'Г', 'Д', 'Е']
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let session = null
let tick = null
let deadline = 0
let warned = false
let muted = false
let lastChapter = null

$('year').textContent = new Date().getFullYear()

function shuffled(items) {
  const values = [...items]
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[values[i], values[j]] = [values[j], values[i]]
  }
  return values
}

function showScreen(screen, focus, scroll = true) {
  screens.forEach(item => {
    item.hidden = item !== screen
    item.classList.remove('is-entering')
  })
  if (!reduced.matches) screen.classList.add('is-entering')
  if (scroll) window.scrollTo({ top: 0, behavior: 'instant' })
  focus?.focus({ preventScroll: true })
}

function stopAudio() {
  audio.pause()
  audio.currentTime = 0
}

function stopTimer() {
  clearInterval(tick)
  tick = null
  stopAudio()
}

function clockText(seconds) {
  const m = String(Math.floor(seconds / 60)).padStart(2, '0')
  const s = String(Math.floor(seconds % 60)).padStart(2, '0')
  return m + ':' + s
}

function updateTimer() {
  if (!session) return
  const remaining = Math.max(0, Math.ceil((deadline - performance.now()) / 1000))
  timeLabel.textContent = clockText(remaining)
  timeBox.classList.toggle('urgent', remaining <= 5)
  timeBox.setAttribute('aria-label', 'Осталось ' + remaining + ' секунд')
  if (remaining <= 3 && remaining > 0 && !warned && !muted) {
    warned = true
    audio.play().catch(() => {})
  }
  if (remaining === 0) submitAnswer(null, true)
}

function startTimer() {
  stopTimer()
  deadline = performance.now() + secondsPerQuestion * 1000
  warned = false
  timeBox.classList.remove('urgent')
  timeLabel.textContent = clockText(secondsPerQuestion)
  timeBox.setAttribute('aria-label', 'Осталось 30 секунд')
  tick = setInterval(updateTimer, 150)
}

function startQuiz(index, trigger = lastChapter) {
  stopTimer()
  lastChapter = trigger
  const original = quiz[index]
  session = {
    topic: index,
    index: 0,
    score: 0,
    totalTime: 0,
    questions: shuffled(original.questions).map(q => ({ ...q, answers: shuffled(q.answers), userAnswer: null, isRightUserAnswer: false }))
  }
  $('current-topic').textContent = shortTitles[index]
  showScreen($('question-screen'))
  renderQuestion()
}

function createAnswer(answer, i) {
  const label = document.createElement('label')
  label.className = 'answer'
  const input = document.createElement('input')
  input.type = 'radio'
  input.name = 'answer'
  input.value = answer
  const content = document.createElement('span')
  const letter = document.createElement('span')
  letter.className = 'answer-letter'
  letter.setAttribute('aria-hidden', 'true')
  letter.textContent = letters[i] || String(i + 1)
  const text = document.createElement('span')
  text.className = 'answer-text'
  text.textContent = answer
  content.append(letter, text)
  label.append(input, content)
  return label
}

function renderQuestion() {
  const { questions, index, topic } = session
  if (index >= questions.length) return renderResult()
  const question = questions[index]
  $('question-title').textContent = question.question
  $('question-image').src = 'img/questions/' + (topic + 1) + '/' + question.numberImg + '.jpg'
  $('question-image').alt = 'Иллюстрация к историческому вопросу'
  $('answers').replaceChildren(...question.answers.map(createAnswer))
  $('answer-error').hidden = true
  $('confirm-answer').firstChild.textContent = index === questions.length - 1 ? 'Завершить раздел ' : 'Подтвердить ответ '
  $('question-counter').textContent = 'Вопрос ' + String(index + 1).padStart(2, '0') + ' / ' + questions.length
  progress.setAttribute('aria-valuemax', String(questions.length))
  progress.setAttribute('aria-valuenow', String(index + 1))
  $('progress-fill').style.width = ((index + 1) / questions.length * 100) + '%'
  if (!reduced.matches) {
    const layout = $('question-layout')
    layout.getAnimations().forEach(animation => animation.cancel())
    layout.animate([{ opacity: 0.3, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' })
  }
  window.scrollTo({ top: 0, behavior: 'instant' })
  $('question-title').focus({ preventScroll: true })
  startTimer()
}

function submitAnswer(answer, timedOut = false) {
  if (!session || tick === null || session.index >= session.questions.length) return
  const elapsed = timedOut ? secondsPerQuestion : Math.min(secondsPerQuestion, Math.max(0, Math.round((performance.now() - (deadline - secondsPerQuestion * 1000)) / 1000)))
  stopTimer()
  const question = session.questions[session.index]
  question.userAnswer = answer
  question.isRightUserAnswer = answer === question.correct
  if (question.isRightUserAnswer) session.score++
  session.totalTime += elapsed
  session.index++
  renderQuestion()
}
form.addEventListener('submit', event => {
  event.preventDefault()
  const selected = form.querySelector('input:checked')
  if (!selected) {
    $('answer-error').hidden = false
    form.querySelector('input')?.focus()
    return
  }
  const timedOut = performance.now() >= deadline
  submitAnswer(timedOut ? null : selected.value, timedOut)
})
form.addEventListener('change', () => { $('answer-error').hidden = true })

function answerInfo(label, text, state = '') {
  const item = document.createElement('div')
  item.className = state
  const key = document.createElement('strong')
  key.textContent = label
  const val = document.createElement('span')
  val.textContent = text
  item.append(key, val)
  return item
}
function reviewItem(question, index, topic) {
  const item = document.createElement('details')
  item.className = 'review-item'
  item.dataset.correct = String(question.isRightUserAnswer)
  const summary = document.createElement('summary')
  const number = document.createElement('span')
  number.className = 'review-index'
  number.textContent = String(index + 1).padStart(2, '0')
  const title = document.createElement('span')
  title.className = 'review-question'
  title.textContent = question.question
  const status = document.createElement('span')
  status.className = 'review-status'
  status.textContent = question.isRightUserAnswer ? 'Верно' : question.userAnswer === null ? 'Нет ответа' : 'Неверно'
  const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  chevron.setAttribute('viewBox', '0 0 24 24')
  chevron.setAttribute('class', 'review-chevron')
  chevron.setAttribute('aria-hidden', 'true')
  chevron.innerHTML = '<path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.5"/>'
  summary.append(number, title, status, chevron)
  const content = document.createElement('div')
  content.className = 'review-content'
  const media = document.createElement('figure')
  media.className = 'review-image'
  const image = document.createElement('img')
  image.src = 'img/questions/' + (topic + 1) + '/' + question.numberImg + '.jpg'
  image.alt = 'Иллюстрация к историческому вопросу'
  image.width = 640
  image.height = 480
  image.loading = 'lazy'
  image.decoding = 'async'
  media.append(image)
  const panel = document.createElement('div')
  const answers = document.createElement('div')
  answers.className = 'review-answers'
  answers.append(answerInfo('Ваш ответ', question.userAnswer ?? 'Время истекло', question.isRightUserAnswer ? 'correct' : 'wrong'))
  if (!question.isRightUserAnswer) answers.append(answerInfo('Правильный ответ', question.correct, 'correct'))
  const explanation = document.createElement('div')
  explanation.className = 'explanation'
  const header = document.createElement('h3')
  header.textContent = 'Пояснение'
  const body = document.createElement('div')
  // Explanation markup is maintained locally in the original questions.js.
  body.innerHTML = question.descrAnswer
  explanation.append(header, body)
  panel.append(answers, explanation)
  content.append(media, panel)
  item.append(summary, content)
  return item
}

function renderResult() {
  stopTimer()
  const { questions, score, topic, totalTime } = session
  const percent = Math.round(score / questions.length * 100)
  const grade = percent > 85 ? 5 : percent > 65 ? 4 : percent > 45 ? 3 : percent > 1 ? 2 : 1
  $('result-topic').textContent = shortTitles[topic]
  $('result-score').textContent = score
  $('result-total').textContent = questions.length
  $('result-message').textContent = percent > 85 ? 'Отличный результат. Вы хорошо знаете эту тему.' : percent > 65 ? 'Хороший результат. Разберите вопросы, в которых ошиблись.' : 'Есть что повторить. Ниже собраны правильные ответы и пояснения к каждому вопросу.'
  $('result-percent').textContent = percent + '%'
  $('result-time').textContent = clockText(totalTime)
  $('result-average').textContent = clockText(Math.round(totalTime / questions.length))
  $('result-grade').textContent = grade
  const items = questions.map((question, index) => reviewItem(question, index, topic))
  $('review-list').replaceChildren(...items)
  $('expand-all').textContent = 'Раскрыть все'
  showScreen($('result-screen'), $('result-title'))
}

function returnToStart() {
  stopTimer()
  session = null
  showScreen($('start-screen'), lastChapter)
}
document.querySelectorAll('[data-quiz]').forEach(button => button.addEventListener('click', () => startQuiz(Number(button.dataset.quiz), button)))
$('exit-quiz').addEventListener('click', returnToStart)
$('result-exit').addEventListener('click', returnToStart)
$('choose-section').addEventListener('click', returnToStart)
$('restart-quiz').addEventListener('click', () => { if (session) startQuiz(session.topic) })
$('expand-all').addEventListener('click', () => {
  const items = [...$('review-list').querySelectorAll('details')]
  const open = items.some(item => !item.open)
  items.forEach(item => { item.open = open })
  $('expand-all').textContent = open ? 'Свернуть все' : 'Раскрыть все'
})
$('sound-toggle').addEventListener('click', () => {
  muted = !muted
  $('sound-toggle').setAttribute('aria-pressed', String(muted))
  $('sound-toggle').setAttribute('aria-label', muted ? 'Включить звуковой сигнал' : 'Выключить звуковой сигнал')
  if (muted) stopAudio()
})
document.addEventListener('visibilitychange', () => { if (!document.hidden && tick !== null) updateTimer() })
window.addEventListener('pagehide', stopTimer)
window.addEventListener('pageshow', event => {
  if (event.persisted && session && !$('question-screen').hidden) {
    tick = setInterval(updateTimer, 150)
    updateTimer()
  }
})
