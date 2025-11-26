$(function () {
  const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );

  function isTouchDevice() {
    return (
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || navigator.msMaxTouchPoints > 0
    );
  }
  // ===== CONFIGURATION CONSTANTS =====

  // Shuffle an array
  function shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  // Patient data with blood types and expected reaction patterns
  let PATIENT_DATA = [
    {
      id: 'p1',
      name: 'chị Quỳnh',
      correctType: 'A',
      pattern: { 'well-a': true, 'well-b': false }, // A+ pattern: reacts with Anti-A only
      avatar: 'images/NQ.png',
    },
    {
      id: 'p2',
      name: 'anh Khoa',
      correctType: 'O',
      pattern: { 'well-a': false, 'well-b': false }, // O- pattern: no reaction
      avatar: 'images/MK.png',
    },
    {
      id: 'p3',
      name: 'cô Chi',
      correctType: 'AB',
      pattern: { 'well-a': true, 'well-b': true }, // AB+ pattern: reacts with both
      avatar: 'images/Chi.png',
    },
    {
      id: 'p4',
      name: 'chú Vủ',
      correctType: 'B',
      pattern: { 'well-a': false, 'well-b': true }, // B- pattern: reacts with Anti-B only
      avatar: 'images/Vu.png',
    },
  ];

  // All possible blood types for quiz
  const ALL_BLOOD_TYPES = ['A', 'B', 'AB', 'O'];

  // Timing constants for visual effects (in milliseconds)
  const REACTION_DELAY_MS = 1000; // Delay before showing reaction results
  const MIXING_DURATION_MS = 1500; // Duration of mixing animation

  // ===== APPLICATION STATE =====

  let currentPatientId = null; // ID of currently tested patient
  let currentPatientData = null; // Data of current patient
  let completedPatients = {}; // Tracks completed tests: { patientId: { tested: bool, guessed: string, correct: bool } }

  // Tracks current test results for active patient
  let currentTestResults = {
    'well-a': null, // null = not tested, true = agglutinated, false = no reaction
    'well-b': null,
  };

  // ===== INITIALIZATION FUNCTIONS =====

  /**
   * Initializes the application
   */
  function initializeApp() {
    // Shuffle the patient data array
    PATIENT_DATA = shuffleArray(PATIENT_DATA);

    // Generate patient buttons and initialize droppables
    generatePatientButtons();
    initializeBloodDroppables();
  }

  /**
   * Generates patient selection buttons and updates progress
   */
  function generatePatientButtons() {
    const $list = $('#patient-list');
    $list.empty();

    PATIENT_DATA.forEach((patient) => {
      const isTested = completedPatients[patient.id] && completedPatients[patient.id].tested;
      const buttonClass = isTested ? 'patient-button tested' : 'patient-button';

      // Create button text with test status if completed
      const buttonText = isTested
        ? `${patient.name} <br/> (Tested: ${completedPatients[patient.id].correct ? '✅' : '❌'}) ${
            patient.correctType
          }`
        : patient.name;

      // Create avatar element if avatar exists
      const avatarHtml = patient.avatar
        ? `<img src="${patient.avatar}" alt="${patient.name}" class="patient-avatar">`
        : '';

      const $button = $(
        `<button class="${buttonClass}" data-id="${patient.id}">
         ${avatarHtml}
         <span class="patient-name">${buttonText}</span>
       </button>`
      );

      // Only attach click handler if patient hasn't been tested
      if (!isTested) {
        $button.on('click', () => startPatientTest(patient));
      }

      $list.append($button);
    });

    updateProgress();
  }

  /**
   * Updates progress message showing how many patients have been tested
   */
  function updateProgress() {
    const testedCount = Object.keys(completedPatients).length;
    const totalCount = PATIENT_DATA.length;
    $('#progress-message').text(`Số lượng: ${testedCount} / ${totalCount} mẫu đã thức hiện.`);

    // Show completion message when all patients are tested
    if (testedCount === totalCount) {
      $('#progress-message').append('<br><strong>All patients tested! Congratulations!</strong>');
    }
  }

  /**
   * Starts a new test for the selected patient
   * @param {Object} patient - Patient data object
   */
  function startPatientTest(patient) {
    // 1. Reset test area to clean state
    resetTestArea();
    // Show mobile hints if on touch device
    if (isTouchDevice()) {
      $('.mobile-hint').show();
    }
    // 2. Set current patient state
    currentPatientId = patient.id;
    currentPatientData = patient;

    // 3. Update UI with patient information
    $('#current-patient-name').text(patient.name);
    $('.patient-name').html(patient.name);
    // Set patient avatar
    if (patient.avatar) {
      $('#current-patient-avatar').attr('src', patient.avatar).attr('alt', patient.name).show();
    } else {
      $('#current-patient-avatar').hide();
    }
    // 4. Show simulation container and hide other screens
    $('#patient-selection-board').hide();
    $('#question-board').hide();
    $('#answer-sheet-dialog').hide();
    $('.dialog-overlay').hide();
    $('#simulation-container').show();
  }

  /**
   * Resets the test area to initial state
   */
  function resetTestArea() {
    // Remove any glow effects
    $('.blood-well.droppable').removeClass('ui-droppable-highlight ui-droppable-hover');
    // Reset blood drop visual elements
    $('.blood-drop')
      .removeClass('agglutination-effect mixed-anti-a mixed-anti-b mixing-animation')
      .css('background-color', 'transparent');

    // Remove any result images
    $('.blood-drop .result-image').remove();

    // Reset well fill elements
    $('.well-fill')
      .removeClass('agglutination-effect mixed-anti-a mixed-anti-b mixing-animation')
      .css('height', '0%');

    // Clear well states
    $('.blood-well').removeClass('has-blood');
    $('.well-indicator').empty();

    // Re-enable reagents
    $('.reagent').removeClass('disabled').css('opacity', 1).draggable('enable');

    // Hide finish button and reset test results
    $('#finish-test-button').hide();
    currentTestResults = { 'well-a': null, 'well-b': null };

    // Reset blood tube
    $('#blood-tube .blood-fill').css('height', '80%');
    $('#blood-tube').draggable('enable').css('opacity', 1);

    // Re-initialize droppable wells for blood
    initializeBloodDroppables();
  }

  // ===== DRAG & DROP SETUP =====

  /**
   * Initialize reagent draggable elements with custom helper
   */
  $('.reagent').draggable({
    revert: 'invalid',
    helper: function () {
      const serumType = $(this).data('serum');
      const imageSrc = serumType === 'anti-a' ? 'images/Anti_A.png' : 'images/Anti_B.png';

      // Create custom drag helper with serum image
      const $helper = $('<div class="reagent-helper"></div>').append(
        $('<img>', {
          src: imageSrc,
          alt: serumType,
          class: 'dragged-reagent-image',
          'data-serum': serumType,
          css: { width: '100%', height: '100%', objectFit: 'contain' },
        })
      );

      // Store image paths for hover effects
      $helper.data('original-src', imageSrc);
      $helper.data(
        'open-src',
        serumType === 'anti-a' ? 'images/Anti_A_open.png' : 'images/Anti_B_open.png'
      );

      return $helper;
    },
    opacity: 1,
    zIndex: 100,
    start: function (event, ui) {
      $(this).css('opacity', '0.6'); // Fade original element during drag
      if (isTouchDevice()) {
        $(this).css('transform', 'scale(1.1)');
      }
    },
    stop: function (event, ui) {
      $(this).css('opacity', '1'); // Restore opacity when drag ends
      if (isTouchDevice()) {
        $(this).css('transform', 'scale(1)');
      }
    },
  });

  // $(document).on('touchstart', function(e) {
  //   if (e.touches.length > 1) {
  //     e.preventDefault();
  //   }
  // });

  // let lastTouchEnd = 0;
  // $(document).on('touchend', function(e) {
  //   const now = (new Date()).getTime();
  //   if (now - lastTouchEnd <= 300) {
  //     e.preventDefault();
  //   }
  //   lastTouchEnd = now;
  // }, false);

  /**
   * Initialize blood tube draggable element
   */
  $('#blood-tube').draggable({
    revert: 'invalid',
    helper: 'clone',
    opacity: 0.8,
    zIndex: 100,
    cancel: '.label', // This prevents dragging when starting on the label
    start: function () {
      $(this).css('cursor', 'grabbing');
      // Add glow to empty wells when dragging starts
      $('.blood-well.droppable:not(.has-blood)').addClass('ui-droppable-highlight');
    },
    stop: function () {
      $(this).css('cursor', 'grab');
      // Remove glow from wells when dragging stops
      $('.blood-well.droppable').removeClass('ui-droppable-highlight');
    },
  });

  /**
   * Initialize or re-initialize wells to accept blood drops
   */
  function initializeBloodDroppables() {
    $('.blood-well.droppable').each(function () {
      const $well = $(this);

      // Destroy existing droppable instance if any
      try {
        $well.droppable('destroy');
      } catch (e) {
        /* Ignore error */
      }

      // Initialize as blood droppable with mobile-friendly settings
      $well.droppable({
        accept: '#blood-tube',
        tolerance: isTouchDevice() ? 'pointer' : 'touch', // Better for touch
        drop: function (event, ui) {
          handleBloodDrop(this, ui);
        },
        over: function (event, ui) {
          $(this).addClass('ui-droppable-hover');
        },
        out: function (event, ui) {
          $(this).removeClass('ui-droppable-hover');
        },
      });
    });
  }

  /**
   * Handles blood tube drop into a well
   * @param {Element} droppableElement - The well element
   * @param {Object} ui - jQuery UI draggable object
   */
  function handleBloodDrop(droppableElement, ui) {
    if (!currentPatientData) return;

    const $droppable = $(droppableElement);
    const wellId = $droppable.data('well');

    // Prevent adding blood to already filled well
    if ($droppable.hasClass('has-blood')) {
      return;
    }
    // Remove highlight from all wells
    $('.blood-well.droppable').removeClass('ui-droppable-highlight ui-droppable-hover');
    // Mark well as having blood
    $droppable.addClass('has-blood');

    // Animate blood filling the well
    const $wellFill = $droppable.find('.well-fill');
    $wellFill.css('height', '100%');

    // Temporarily show blood color in drop element for visual feedback
    const $bloodDrop = $droppable.find('.blood-drop');
    setTimeout(() => {
      $bloodDrop.css('background-color', '#c43232');
    }, 2000);
    setTimeout(() => {
      $bloodDrop.css('background-color', 'transparent'); // Hide after animation
    }, 2000);

    // Reduce blood level in tube
    const $bloodFill = $('#blood-tube .blood-fill');
    const currentHeight = parseInt($bloodFill.height());
    $bloodFill.css('height', currentHeight - 30 + '%');

    // Disable tube if empty
    if (currentHeight <= 20) {
      $('#blood-tube').draggable('disable').css('opacity', 0.5);
    }

    // Convert well to accept serum instead of blood
    setupSerumDroppable($droppable, wellId);
  }

  /**
   * Converts a blood-filled well to accept serum drops
   * @param {jQuery} $droppable - The well jQuery element
   * @param {string} wellId - ID of the well ('well-a' or 'well-b')
   */
  function setupSerumDroppable($droppable, wellId) {
    // Destroy blood droppable
    $droppable.droppable('destroy');

    // Determine which serum this well accepts
    const requiredReagentSelector = wellId === 'well-a' ? '#anti-a' : '#anti-b';

    // Initialize as serum droppable
    $droppable.droppable({
      accept: requiredReagentSelector,
      tolerance: 'touch',
      drop: function (event, ui) {
        handleSerumDrop($droppable, wellId, ui);
      },
      over: function (event, ui) {
        $(this).addClass('ui-droppable-hover');
        // Change to open serum image on hover
        const $helper = ui.helper;
        const openSrc = $helper.data('open-src');
        if (openSrc) {
          $helper.find('.dragged-reagent-image').attr('src', openSrc);
        }
      },
      out: function (event, ui) {
        $(this).removeClass('ui-droppable-hover');
        // Revert to original serum image
        const $helper = ui.helper;
        const originalSrc = $helper.data('original-src');
        if (originalSrc) {
          $helper.find('.dragged-reagent-image').attr('src', originalSrc);
        }
      },
    });
  }

  /**
   * Handles serum drop into a blood-filled well
   * @param {jQuery} $droppable - The well jQuery element
   * @param {string} wellId - ID of the well
   * @param {Object} ui - jQuery UI draggable object
   */
  function handleSerumDrop($droppable, wellId, ui) {
    if (!currentPatientData) return;

    const serumId = ui.draggable.data('serum');

    // Validate correct serum is dropped into correct well
    if (wellId.replace('well-', 'anti-') !== serumId) {
      alert(
        `Please drop the ${serumId
          .toUpperCase()
          .replace('-', ' ')} serum into the corresponding ${wellId
          .toUpperCase()
          .replace('WELL-', 'WELL ')}.`
      );
      return;
    }

    // Prevent re-testing the same well
    if (currentTestResults[wellId] !== null) {
      console.log(`${serumId} already applied to ${wellId}`);
      return;
    }

    // Get expected reaction pattern for this patient
    const shouldAgglutinate = currentPatientData.pattern[wellId];

    // Start mixing visual effects
    const mixedColorClass = `mixed-${serumId}`;
    const $bloodDrop = $droppable.find('.blood-drop');
    const $wellFill = $droppable.find('.well-fill');

    $bloodDrop.addClass(mixedColorClass);
    $wellFill.addClass(mixedColorClass);

    // Disable the used reagent
    ui.draggable.draggable('disable').css('opacity', 0.5);

    // Schedule reaction visualization after delay
    setTimeout(() => {
      applyReactionVisual(wellId, $bloodDrop, $wellFill, shouldAgglutinate, mixedColorClass);
    }, REACTION_DELAY_MS);
  }

  /**
   * Applies the final visual reaction and updates state
   * @param {string} wellId - ID of the well
   * @param {jQuery} $bloodDrop - Blood drop jQuery element
   * @param {jQuery} $wellFill - Well fill jQuery element
   * @param {boolean} shouldAgglutinate - Whether agglutination should occur
   * @param {string} mixedColorClass - CSS class for mixed color
   */
  function applyReactionVisual(wellId, $bloodDrop, $wellFill, shouldAgglutinate, mixedColorClass) {
    // Start mixing animation on both elements
    $bloodDrop.addClass('mixing-animation');
    $wellFill.addClass('mixing-animation');

    // After mixing completes, show final result
    setTimeout(() => {
      // Clean up mixing visuals
      $bloodDrop.removeClass('mixing-animation ' + mixedColorClass);
      $wellFill.removeClass('mixing-animation ' + mixedColorClass);

      // Hide well fill to show result image
      $wellFill.css('height', '0%');

      // Determine result image based on reaction
      let imageSrc = '';
      if (shouldAgglutinate) {
        imageSrc = wellId === 'well-a' ? 'images/react_A.png' : 'images/react_B.png';
        currentTestResults[wellId] = true;
      } else {
        imageSrc = wellId === 'well-a' ? 'images/no_react_A.png' : 'images/no_react_B.png';
        currentTestResults[wellId] = false;
      }

      // Create and display result image
      const $resultImage = $('<img>', {
        class: 'result-image',
        src: imageSrc,
        alt: shouldAgglutinate ? 'Agglutination Reaction' : 'No Reaction',
      });

      $bloodDrop.find('.result-image').remove();
      $bloodDrop.append($resultImage);
      $resultImage.hide().fadeIn(1000);

      // Update visual indicator
      updateIndicator(wellId, shouldAgglutinate);

      // Check if test is complete
      checkTestCompletion();
    }, MIXING_DURATION_MS);
  }

  /**
   * Updates the visual indicator for a well
   * @param {string} wellId - ID of the well
   * @param {boolean} isAgglutinated - Whether agglutination occurred
   */
  function updateIndicator(wellId, isAgglutinated) {
    const $indicator = $(`#${wellId}-indicator`);
    $indicator.html(isAgglutinated ? '✅' : '❌');
  }

  /**
   * Checks if both wells have been tested and shows finish button
   */
  function checkTestCompletion() {
    const allTested = Object.values(currentTestResults).every((result) => result !== null);
    if (allTested) {
      $('#finish-test-button').show();
    }
  }

  // ===== QUIZ AND RESULTS FUNCTIONS =====

  /**
   * Shows the answer sheet dialog with test results and quiz
   */
  function showAnswerSheetDialog() {
    // Create overlay if it doesn't exist
    if ($('.dialog-overlay').length === 0) {
      $('body').append('<div class="dialog-overlay"></div>');
    }

    // Hide simulation and show dialog
    $('#simulation-container').hide();

    // Populate dialog with patient data and results
    $('#dialog-patient-name').text(currentPatientData.name);

    // Update reaction results display
    $('#result-anti-a')
      .text(currentTestResults['well-a'] ? 'Ngưng kết hồng cầu' : 'Không phản ứng')
      .removeClass('result-positive result-negative')
      .addClass(currentTestResults['well-a'] ? 'result-positive' : 'result-negative');

    $('#result-anti-b')
      .text(currentTestResults['well-b'] ? 'Ngưng kết hồng cầu' : 'Không phản ứng')
      .removeClass('result-positive result-negative')
      .addClass(currentTestResults['well-b'] ? 'result-positive' : 'result-negative');

    // Generate quiz options
    const $choices = $('#answer-sheet-dialog #answer-choices');
    $choices.empty();

    ALL_BLOOD_TYPES.forEach((type) => {
      const uniqueId = `dialog-type-${type}`;
      const input = `<input type="radio" id="${uniqueId}" name="dialog-bloodtype" value="${type}">`;
      const label = `<label for="${uniqueId}">${type}</label>`;
      $choices.append(`<div>${input}${label}</div>`);
    });

    // Reset quiz state
    $('#answer-sheet-dialog #feedback-message').empty();
    $('#answer-sheet-dialog #submit-answer-button').show();
    $('#answer-sheet-dialog #next-patient-button').hide();
    $('#answer-sheet-dialog input[name="dialog-bloodtype"]').prop('checked', false);

    // Show dialog
    $('#answer-sheet-dialog').show();
    $('.dialog-overlay').show();
  }

  /**
   * Handles quiz answer submission
   */
  function submitAnswer() {
    const selectedType = $('#answer-sheet-dialog input[name="dialog-bloodtype"]:checked').val();
    const correctType = currentPatientData.correctType;
    const $feedback = $('#answer-sheet-dialog #feedback-message');

    if (!selectedType) {
      $feedback.text('Please select a blood type before submitting.');
      return;
    }

    const isCorrect = selectedType === correctType;

    // Display feedback message
    if (isCorrect) {
      $feedback.html(
        `✅ <strong>Chính xác!</strong> Nhóm máu của ${currentPatientData.name} là <strong>${correctType}</strong>. Good job!`
      );
    } else {
      $feedback.html(
        `❌ <strong>Chưa chính xác.</strong> Bạn chọn ${selectedType}. Đáp án đúng là <strong>${correctType}</strong>.`
      );
    }

    // Save result
    completedPatients[currentPatientId] = {
      tested: true,
      guessed: selectedType,
      correct: isCorrect,
    };

    // Update UI
    $('#answer-sheet-dialog #submit-answer-button').hide();
    $('#answer-sheet-dialog #next-patient-button').show();
  }

  /**
   * Moves to the next patient after quiz completion
   */
  function nextPatient() {
    // Hide dialog
    $('#answer-sheet-dialog').hide();
    $('.dialog-overlay').hide();

    // Reset current patient state
    currentPatientId = null;
    currentPatientData = null;

    // Return to selection board with updated buttons
    generatePatientButtons();
    $('#patient-selection-board').show();
  }

  // ===== EVENT HANDLERS =====

  // Reset test button
  $('#reset-button').on('click', resetTestArea);

  // Finish test and show quiz
  $('#finish-test-button').on('click', showAnswerSheetDialog);

  // Quiz submission (using event delegation for dynamic elements)
  $(document).on('click', '#answer-sheet-dialog #submit-answer-button', submitAnswer);
  $(document).on('click', '#answer-sheet-dialog #next-patient-button', nextPatient);

  // Close dialog when clicking overlay
  $(document).on('click', '.dialog-overlay', function () {
    $('#answer-sheet-dialog').hide();
    $('.dialog-overlay').hide();

    // Return to appropriate screen based on test completion status
    if (currentPatientData && !$('#finish-test-button').is(':visible')) {
      $('#simulation-container').show(); // Return to incomplete test
    } else {
      nextPatient(); // Return to selection
    }
  });

  // ===== INITIALIZATION =====

  // Generate patient buttons and initialize droppables on page load
  initializeApp();
});
