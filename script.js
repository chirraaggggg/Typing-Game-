const RANDOM_QUOTE_API_URL = 'https://api.quotable.io/random?tags=&author='
const FALLBACK_QUOTE_API_URL = 'https://dummyjson.com/quotes/random'
const quoteDisplayElement = document.getElementById('quoteDisplay')
const quoteInputElement = document.getElementById('quoteInput')
const timerElement = document.getElementById('timer')
const wpmElement = document.getElementById('wpm')
const accuracyElement = document.getElementById('accuracy')
const restartBtn = document.getElementById('restartBtn')

let correct = true
let startTime
let timerInterval
let currentQuote = ''
let totalCharacters = 0
let correctCharacters = 0

// Initialize the game
document.addEventListener('DOMContentLoaded', () => {
    renderNewQuote()
    setupEventListeners()
})

function setupEventListeners() {
    quoteInputElement.addEventListener('input', handleInput)
    
    if (restartBtn) {
        restartBtn.addEventListener('click', restartGame)
    }
    
    // Allow restart with Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            restartGame()
        }
    })
}

function startTimer() {
  timerElement.innerText = 0
  startTime = new Date()
  timerInterval = setInterval(() => {
      timerElement.innerText = getTimerTime()
      updateWPM()
  }, 1000)
}

function stopTimer() {
  if (timerInterval) {
      clearInterval(timerInterval)
      timerInterval = null
  }
}

function resetTimer() {
  stopTimer()
  timerElement.innerText = '0'
}

function getTimerTime() {
  return Math.floor((new Date() - startTime) / 1000)
}

function handleInput() {
  // Start timer on first character
  if (quoteInputElement.value.length === 1 && !startTime) {
      startTimer()
  }
  
  const arrayQuote = quoteDisplayElement.querySelectorAll('span')
  const arrayValue = quoteInputElement.value.split('')
  
  correct = true
  correctCharacters = 0
  totalCharacters = arrayValue.length
  
  // Reset all spans first
  arrayQuote.forEach(characterSpan => {
      characterSpan.classList.remove('correct', 'incorrect')
  })
  
  // Check each character
  arrayValue.forEach((character, index) => {
      const characterSpan = arrayQuote[index]
      
      if (characterSpan) {
          if (character === characterSpan.innerText) {
              characterSpan.classList.add('correct')
              correctCharacters++
          } else {
              characterSpan.classList.add('incorrect')
              correct = false
          }
      }
  })
  
  // Update accuracy
  updateAccuracy()
  
  // Check if quote is completed
  if (arrayValue.length === arrayQuote.length && correct) {
      stopTimer()
      showResults()
  }
  
  // Prevent typing beyond quote length
  if (quoteInputElement.value.length > arrayQuote.length) {
      quoteInputElement.value = quoteInputElement.value.substring(0, arrayQuote.length)
  }
}

function updateWPM() {
  if (!startTime || !wpmElement) return
  
  const timeInMinutes = getTimerTime() / 60
  const wordsTyped = correctCharacters / 5 // Standard: 5 characters = 1 word
  const wpm = timeInMinutes > 0 ? Math.round(wordsTyped / timeInMinutes) : 0
  
  wpmElement.innerText = wpm
}

function updateAccuracy() {
  if (!accuracyElement || totalCharacters === 0) return
  
  const accuracy = Math.round((correctCharacters / totalCharacters) * 100)
  accuracyElement.innerText = accuracy + '%'
}

function showResults() {
  const timeInMinutes = getTimerTime() / 60
  const wordsTyped = currentQuote.length / 5
  const finalWPM = Math.round(wordsTyped / timeInMinutes)
  
  alert(`Congratulations! 
Time: ${getTimerTime()} seconds
WPM: ${finalWPM}
Accuracy: 100%`)
}

function restartGame() {
  resetTimer()
  quoteInputElement.value = ''
  startTime = null
  correct = true
  totalCharacters = 0
  correctCharacters = 0
  
  if (wpmElement) wpmElement.innerText = '0'
  if (accuracyElement) accuracyElement.innerText = '100%'
  
  renderNewQuote()
  quoteInputElement.focus()
}

async function renderNewQuote() {
  try {
      // Try primary API first
      let response = await fetch(RANDOM_QUOTE_API_URL)
      let data = await response.json()
      
      if (!response.ok || !data.content) {
          throw new Error('Primary API failed')
      }
      
      currentQuote = data.content
      
  } catch (error) {
      try {
          // Fallback to secondary API
          let response = await fetch(FALLBACK_QUOTE_API_URL)
          let data = await response.json()
          
          if (!response.ok || !data.quote) {
              throw new Error('Fallback API failed')
          }
          
          currentQuote = data.quote
          
      } catch (fallbackError) {
          // Use default quote if both APIs fail
          currentQuote = "The quick brown fox jumps over the lazy dog. This pangram contains every letter of the alphabet and is perfect for typing practice."
      }
  }
  
  // Display the quote character by character in spans
  quoteDisplayElement.innerHTML = ''
  currentQuote.split('').forEach(character => {
      const characterSpan = document.createElement('span')
      characterSpan.innerText = character
      quoteDisplayElement.appendChild(characterSpan)
  })
}

function removePunctuation(text) {
  // Remove punctuation but keep spaces and convert to lowercase
  return text
      .toLowerCase()
      .replace(/[.,!?;:"'-]/g, '') // Remove common punctuation
      .replace(/\s+/g, ' ') // Replace multiple spaces with single space
      .trim() // Remove leading/trailing spaces
}