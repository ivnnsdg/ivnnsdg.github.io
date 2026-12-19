(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CswaPortfolio = api;

  if (typeof document !== "undefined") {
    const gallery = document.querySelector("[data-cswa-gallery]");
    if (gallery) api.loadGallery(gallery);
  }
})(typeof self !== "undefined" ? self : this, function () {
  const DATA_URL = "data/cswa-models.json";
  const numberFormatter = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 20,
    useGrouping: true,
  });
  const volumeDifferenceFormatter = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: true,
  });

  function positiveNumber(value) {
    if (value === null || value === "" || typeof value === "boolean") return null;
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
  }

  function calculateRelativeError(referenceVolume, modeledVolume) {
    const reference = positiveNumber(referenceVolume);
    const modeled = positiveNumber(modeledVolume);
    if (reference === null || modeled === null) return null;
    return Math.abs(modeled - reference) / reference * 100;
  }

  function formatRelativeError(error) {
    return error === null ? "—" : `${error.toFixed(4)}%`;
  }

  function formatVolume(value, unit = "mm³") {
    const number = positiveNumber(value);
    return number === null ? "—" : `${numberFormatter.format(number)} ${unit}`;
  }

  function isImageReady(image) {
    return Boolean(
      image
      && typeof image.src === "string" && image.src.trim()
      && typeof image.caption === "string" && image.caption.trim()
    );
  }

  function isModelReady(model) {
    return Boolean(
      model
      && typeof model.problemNumber === "string" && model.problemNumber.trim()
      && Array.isArray(model.images) && model.images.length
      && model.images.every(isImageReady)
      && typeof model.whatILearned === "string" && model.whatILearned.trim()
    );
  }

  function appendMetric(container, label, value, emphasized = false) {
    const metric = document.createElement("div");
    if (emphasized) metric.className = "is-emphasized";
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = label;
    description.textContent = value;
    metric.append(term, description);
    container.append(metric);
  }

  function appendLearningText(container, text, highlights = []) {
    const phrases = highlights.filter((phrase) => typeof phrase === "string" && phrase.length);
    let remaining = text;
    while (remaining) {
      let match = null;
      phrases.forEach((phrase) => {
        const index = remaining.indexOf(phrase);
        if (index >= 0 && (!match || index < match.index)) match = { phrase, index };
      });
      if (!match) {
        container.append(document.createTextNode(remaining));
        break;
      }
      if (match.index > 0) container.append(document.createTextNode(remaining.slice(0, match.index)));
      const strong = document.createElement("strong");
      strong.textContent = match.phrase;
      container.append(strong);
      remaining = remaining.slice(match.index + match.phrase.length);
    }
  }

  function initializeLightbox() {
    let viewer = document.querySelector(".cswa-viewer");
    if (viewer?.cswaOpen) return viewer.cswaOpen;
    if (!viewer) {
      viewer = document.createElement("div");
      viewer.className = "viewer cswa-viewer";
      viewer.hidden = true;
      viewer.setAttribute("role", "dialog");
      viewer.setAttribute("aria-modal", "true");
      viewer.setAttribute("aria-label", "Practice model image viewer");
      viewer.innerHTML = '<div class="viewer-stage"><img class="viewer-img" alt="" draggable="false"></div>'
        + '<button class="viewer-btn viewer-close" type="button" aria-label="Close image viewer">×</button>'
        + '<button class="viewer-btn viewer-prev" type="button" aria-label="Previous image">←</button>'
        + '<button class="viewer-btn viewer-next" type="button" aria-label="Next image">→</button>'
        + '<div class="cswa-viewer-caption"><span></span><b></b></div>'
        + '<div class="viewer-zoom"><button class="viewer-btn viewer-zoom-out" type="button" aria-label="Zoom out">−</button><button class="viewer-btn viewer-fit" type="button">Fit to Screen</button><button class="viewer-btn viewer-zoom-in" type="button" aria-label="Zoom in">+</button></div>';
      document.body.append(viewer);
    }

    const stage = viewer.querySelector(".viewer-stage");
    const image = viewer.querySelector(".viewer-img");
    const closeButton = viewer.querySelector(".viewer-close");
    const previousButton = viewer.querySelector(".viewer-prev");
    const nextButton = viewer.querySelector(".viewer-next");
    const caption = viewer.querySelector(".cswa-viewer-caption span");
    const counter = viewer.querySelector(".cswa-viewer-caption b");
    const MAX_ZOOM = 5;
    const MAX_FIT_UPSCALE = 2;
    let items = [];
    let index = 0;
    let scale = 1;
    let tx = 0;
    let ty = 0;
    let baseWidth = 0;
    let baseHeight = 0;
    let trigger = null;
    let inertedElements = [];
    let swipeStart = null;
    const pointers = new Map();
    let pinch = null;

    const applyTransform = (animate) => {
      image.style.transition = animate ? "transform .14s ease-out" : "none";
      image.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
      stage.classList.toggle("is-zoomed", scale > 1.001);
    };

    const clampPan = () => {
      const maxX = Math.max(0, (baseWidth * scale - stage.clientWidth) / 2);
      const maxY = Math.max(0, (baseHeight * scale - stage.clientHeight) / 2);
      tx = Math.min(maxX, Math.max(-maxX, tx));
      ty = Math.min(maxY, Math.max(-maxY, ty));
    };

    const resetView = (animate = false) => {
      scale = 1;
      tx = 0;
      ty = 0;
      applyTransform(animate);
    };

    const fitImage = () => {
      if (!image.naturalWidth) return;
      const ratio = Math.min(stage.clientWidth / image.naturalWidth, stage.clientHeight / image.naturalHeight, MAX_FIT_UPSCALE);
      baseWidth = image.naturalWidth * ratio;
      baseHeight = image.naturalHeight * ratio;
      image.style.width = `${baseWidth}px`;
      image.style.height = `${baseHeight}px`;
      clampPan();
      applyTransform(false);
    };

    const zoomAt = (clientX, clientY, nextScale, animate) => {
      const rect = stage.getBoundingClientRect();
      const px = clientX - (rect.left + rect.width / 2);
      const py = clientY - (rect.top + rect.height / 2);
      const target = Math.min(MAX_ZOOM, Math.max(1, nextScale));
      const ratio = target / scale;
      tx = px - (px - tx) * ratio;
      ty = py - (py - ty) * ratio;
      scale = target;
      if (scale === 1) tx = ty = 0;
      clampPan();
      applyTransform(animate);
    };

    const zoomAtCenter = (factor) => {
      const rect = stage.getBoundingClientRect();
      zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, scale * factor, true);
    };

    const showImage = (nextIndex) => {
      index = (nextIndex + items.length) % items.length;
      resetView();
      image.style.visibility = "hidden";
      image.style.width = "";
      image.style.height = "";
      image.alt = items[index].caption;
      image.src = items[index].src;
      caption.textContent = items[index].caption;
      counter.textContent = `${index + 1} / ${items.length}`;
      previousButton.hidden = items.length < 2;
      nextButton.hidden = items.length < 2;
    };

    const onKeydown = (event) => {
      if (event.key === "Escape") closeViewer();
      else if (event.key === "ArrowLeft" && items.length > 1) showImage(index - 1);
      else if (event.key === "ArrowRight" && items.length > 1) showImage(index + 1);
      else if (event.key === "+" || event.key === "=") zoomAtCenter(1.4);
      else if (event.key === "-" || event.key === "_") zoomAtCenter(1 / 1.4);
      else if (event.key === "0") resetView(true);
      else if (event.key === "Tab") {
        const focusable = [...viewer.querySelectorAll("button")].filter((button) => !button.hidden);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      if (["Escape", "ArrowLeft", "ArrowRight", "+", "=", "-", "_", "0"].includes(event.key)) event.preventDefault();
    };

    const open = (images, startIndex = 0) => {
      items = images;
      trigger = document.activeElement;
      inertedElements = [...document.body.children].filter((element) => element !== viewer && element.tagName !== "SCRIPT" && !element.inert);
      inertedElements.forEach((element) => { element.inert = true; });
      document.documentElement.classList.add("viewer-open");
      viewer.hidden = false;
      showImage(startIndex);
      closeButton.focus();
      document.addEventListener("keydown", onKeydown);
    };

    function closeViewer() {
      if (viewer.hidden) return;
      viewer.hidden = true;
      document.documentElement.classList.remove("viewer-open");
      document.removeEventListener("keydown", onKeydown);
      image.removeAttribute("src");
      pointers.clear();
      pinch = null;
      inertedElements.forEach((element) => { element.inert = false; });
      inertedElements = [];
      trigger?.focus({ preventScroll: true });
    }

    image.addEventListener("load", () => {
      fitImage();
      resetView();
      image.style.visibility = "visible";
      [index - 1, index + 1].forEach((neighbor) => {
        if (items.length > 1) new Image().src = items[(neighbor + items.length) % items.length].src;
      });
    });
    previousButton.addEventListener("click", () => showImage(index - 1));
    nextButton.addEventListener("click", () => showImage(index + 1));
    closeButton.addEventListener("click", closeViewer);
    viewer.querySelector(".viewer-zoom-in").addEventListener("click", () => zoomAtCenter(1.4));
    viewer.querySelector(".viewer-zoom-out").addEventListener("click", () => zoomAtCenter(1 / 1.4));
    viewer.querySelector(".viewer-fit").addEventListener("click", () => resetView(true));
    viewer.addEventListener("wheel", (event) => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      zoomAt(event.clientX, event.clientY, scale * Math.exp(-event.deltaY * unit * .004), true);
    }, { passive: false });

    const pinchState = () => {
      const [a, b] = [...pointers.values()];
      return {
        distance: Math.hypot(a.x - b.x, a.y - b.y),
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      };
    };

    stage.addEventListener("pointerdown", (event) => {
      stage.setPointerCapture?.(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      swipeStart = pointers.size === 1 ? { x: event.clientX, y: event.clientY } : null;
      if (pointers.size === 2) pinch = pinchState();
      stage.classList.toggle("is-dragging", scale > 1.001 && pointers.size === 1);
    });
    stage.addEventListener("pointermove", (event) => {
      const pointer = pointers.get(event.pointerId);
      if (!pointer) return;
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      if (pointers.size === 2 && pinch?.distance > 0) {
        const next = pinchState();
        zoomAt(next.x, next.y, scale * (next.distance / pinch.distance), false);
        tx += next.x - pinch.x;
        ty += next.y - pinch.y;
        clampPan();
        applyTransform(false);
        pinch = next;
      } else if (pointers.size === 1 && scale > 1.001) {
        tx += dx;
        ty += dy;
        clampPan();
        applyTransform(false);
      }
    });
    const endPointer = (event) => {
      if (scale === 1 && swipeStart && pointers.size === 1) {
        const distanceX = event.clientX - swipeStart.x;
        const distanceY = event.clientY - swipeStart.y;
        if (Math.abs(distanceX) > 55 && Math.abs(distanceX) > Math.abs(distanceY) * 1.25) {
          showImage(index + (distanceX < 0 ? 1 : -1));
        }
      }
      pointers.delete(event.pointerId);
      if (pointers.size < 2) pinch = null;
      if (!pointers.size) stage.classList.remove("is-dragging");
    };
    stage.addEventListener("pointerup", endPointer);
    stage.addEventListener("pointercancel", endPointer);
    stage.addEventListener("dblclick", (event) => {
      if (scale > 1.001) resetView(true);
      else zoomAt(event.clientX, event.clientY, 2.5, true);
    });
    if ("ResizeObserver" in window) new ResizeObserver(fitImage).observe(stage);
    viewer.cswaOpen = open;
    return open;
  }

  function createCarousel(model, openLightbox) {
    const carousel = document.createElement("div");
    carousel.className = "cswa-model-carousel";
    carousel.tabIndex = 0;
    carousel.setAttribute("aria-roledescription", "carousel");
    carousel.setAttribute("aria-label", `${model.problemNumber} images`);

    const stage = document.createElement("div");
    stage.className = "cswa-model-media";
    const openButton = document.createElement("button");
    openButton.className = "cswa-model-image-open";
    openButton.type = "button";
    const image = document.createElement("img");
    image.loading = "lazy";
    image.decoding = "async";
    const caption = document.createElement("p");
    caption.className = "cswa-image-caption";
    openButton.append(image);
    stage.append(openButton);

    const toolbar = document.createElement("div");
    toolbar.className = "cswa-carousel-toolbar";
    const previousButton = document.createElement("button");
    previousButton.className = "cswa-carousel-button";
    previousButton.type = "button";
    previousButton.setAttribute("aria-label", `Previous ${model.problemNumber} image`);
    previousButton.textContent = "←";
    const counter = document.createElement("span");
    counter.className = "cswa-carousel-counter";
    counter.setAttribute("aria-live", "polite");
    const nextButton = document.createElement("button");
    nextButton.className = "cswa-carousel-button";
    nextButton.type = "button";
    nextButton.setAttribute("aria-label", `Next ${model.problemNumber} image`);
    nextButton.textContent = "→";
    toolbar.append(previousButton, counter, nextButton);

    const thumbnails = document.createElement("div");
    thumbnails.className = "cswa-carousel-thumbnails";
    thumbnails.setAttribute("aria-label", `${model.problemNumber} image selection`);
    let activeIndex = 0;
    let imageRequest = 0;

    const showImage = (index) => {
      const currentRequest = ++imageRequest;
      activeIndex = (index + model.images.length) % model.images.length;
      const nextImage = model.images[activeIndex];
      image.classList.add("is-switching");
      window.setTimeout(() => {
        if (currentRequest !== imageRequest) return;
        image.src = nextImage.src;
        image.alt = `${model.problemNumber}: ${nextImage.caption}`;
        caption.textContent = nextImage.caption;
        openButton.setAttribute("aria-label", `Open ${model.problemNumber}, ${nextImage.caption}`);
        image.classList.remove("is-switching");
      }, 90);
      counter.textContent = `${activeIndex + 1} / ${model.images.length}`;
      thumbnails.querySelectorAll("button").forEach((button, index) => {
        const active = index === activeIndex;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-current", active ? "true" : "false");
      });
    };

    model.images.forEach((imageData, index) => {
      const thumbnail = document.createElement("button");
      thumbnail.type = "button";
      thumbnail.className = "cswa-carousel-thumbnail";
      thumbnail.setAttribute("aria-label", `Show ${imageData.caption}`);
      const thumbnailImage = document.createElement("img");
      thumbnailImage.src = imageData.src;
      thumbnailImage.alt = "";
      thumbnailImage.loading = "lazy";
      thumbnailImage.decoding = "async";
      thumbnail.append(thumbnailImage);
      thumbnail.addEventListener("click", () => showImage(index));
      thumbnails.append(thumbnail);
    });

    previousButton.addEventListener("click", () => showImage(activeIndex - 1));
    nextButton.addEventListener("click", () => showImage(activeIndex + 1));
    openButton.addEventListener("click", () => openLightbox(model.images, activeIndex));
    carousel.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft" && model.images.length > 1) {
        event.preventDefault();
        showImage(activeIndex - 1);
      } else if (event.key === "ArrowRight" && model.images.length > 1) {
        event.preventDefault();
        showImage(activeIndex + 1);
      }
    });

    const singleImage = model.images.length === 1;
    toolbar.hidden = singleImage;
    thumbnails.hidden = singleImage;
    showImage(0);
    carousel.append(stage, caption, toolbar, thumbnails);
    return carousel;
  }

  function createModelCard(model, openLightbox) {
    const article = document.createElement("article");
    article.className = "cswa-model-card";

    const header = document.createElement("header");
    header.className = "cswa-model-heading";
    const heading = document.createElement("h3");
    heading.textContent = `Practice Problem ${model.problemNumber.replace(/^PP/i, "")} — ${model.title || ""}`.trim();
    const difficulty = document.createElement("p");
    difficulty.className = "cswa-model-difficulty";
    difficulty.textContent = `Difficulty: ${model.difficulty}`;
    header.append(heading, difficulty);

    const carousel = createCarousel(model, openLightbox);
    const information = document.createElement("section");
    information.className = "cswa-model-information";
    const metadata = document.createElement("dl");
    metadata.className = "cswa-model-metadata";
    [
      ["Difficulty", model.difficulty],
      ["Software", model.software],
      ["Certification Practice", model.certificationPractice],
      ["Modeling Features", model.modelingFeatures],
    ].forEach(([label, value]) => {
      if (value) appendMetric(metadata, label, value);
    });
    const volumeSection = document.createElement("div");
    volumeSection.className = "cswa-model-volume";
    const volumeHeading = document.createElement("h4");
    volumeHeading.textContent = "Volume Verification";
    const metrics = document.createElement("dl");
    metrics.className = "cswa-volume-metrics";
    const reference = positiveNumber(model.referenceVolume);
    const modeled = positiveNumber(model.modeledVolume);
    appendMetric(metrics, "Reference Volume", formatVolume(model.referenceVolume, model.volumeUnit));
    appendMetric(metrics, "My Model Volume", formatVolume(model.modeledVolume, model.volumeUnit));
    appendMetric(
      metrics,
      "Absolute Difference",
      reference !== null && modeled !== null
        ? `${volumeDifferenceFormatter.format(Math.abs(modeled - reference))} ${model.volumeUnit}`
        : "—"
    );
    appendMetric(
      metrics,
      "Relative Volume Error",
      formatRelativeError(calculateRelativeError(model.referenceVolume, model.modeledVolume)),
      true
    );
    volumeSection.append(volumeHeading, metrics);
    information.append(metadata, volumeSection);

    let skills = null;
    if (Array.isArray(model.skillsPracticed) && model.skillsPracticed.length) {
      skills = document.createElement("section");
      skills.className = "cswa-skills";
      const skillsHeading = document.createElement("h4");
      skillsHeading.textContent = "Skills Practiced";
      const skillList = document.createElement("ul");
      model.skillsPracticed.forEach((skill) => {
        const item = document.createElement("li");
        item.textContent = skill;
        skillList.append(item);
      });
      skills.append(skillsHeading, skillList);
    }

    const learning = document.createElement("details");
    learning.className = "cswa-learning";
    const learningHeading = document.createElement("summary");
    learningHeading.textContent = "What I Learned";
    const learningContent = document.createElement("div");
    learningContent.className = "cswa-learning-content";
    const learningCopy = document.createElement("p");
    appendLearningText(learningCopy, model.whatILearned, model.learningEmphasis);
    learningContent.append(learningCopy);
    learning.append(learningHeading, learningContent);

    article.append(header, carousel, information);
    if (skills) article.append(skills);
    article.append(learning);
    return article;
  }

  function renderGallery(container, models) {
    const readyModels = models.filter(isModelReady);
    container.textContent = "";
    container.dataset.modelCount = String(readyModels.length);

    if (!readyModels.length) {
      const placeholder = document.createElement("div");
      placeholder.className = "cswa-models-placeholder";
      const eyebrow = document.createElement("p");
      eyebrow.className = "eyebrow";
      eyebrow.textContent = "Practice portfolio";
      const heading = document.createElement("h3");
      heading.textContent = "Models coming soon";
      const copy = document.createElement("p");
      copy.textContent = "Completed practice models, volume checks, and learning notes will appear here.";
      placeholder.append(eyebrow, heading, copy);
      container.append(placeholder);
      return;
    }

    let openLightbox = () => {};
    if (typeof initializeLightbox === "function") openLightbox = initializeLightbox();
    readyModels.forEach((model) => container.append(createModelCard(model, openLightbox)));
  }

  function imageAvailable(src) {
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(true);
      image.onerror = () => resolve(false);
      image.src = src;
    });
  }

  async function modelsWithAvailableImages(models) {
    const checks = await Promise.all(models.filter(isModelReady).map(async (model) => {
      const images = await Promise.all(model.images.map((image) => imageAvailable(image.src)));
      return images.every(Boolean) ? model : null;
    }));
    return checks.filter(Boolean);
  }

  async function loadGallery(container, dataUrl = DATA_URL) {
    try {
      const response = await fetch(dataUrl);
      if (!response.ok) throw new Error(`Unable to load ${dataUrl}`);
      const models = await response.json();
      if (!Array.isArray(models)) throw new TypeError("CSWA model data must be an array");
      renderGallery(container, await modelsWithAvailableImages(models));
    } catch (error) {
      container.textContent = "";
      const message = document.createElement("p");
      message.className = "cswa-data-error";
      message.textContent = "The CSWA practice portfolio could not be loaded. Please try again later.";
      container.append(message);
      console.error("Unable to load CSWA practice models", error);
    }
  }

  return {
    calculateRelativeError,
    formatRelativeError,
    formatVolume,
    isModelReady,
    modelsWithAvailableImages,
    renderGallery,
    loadGallery,
  };
});
