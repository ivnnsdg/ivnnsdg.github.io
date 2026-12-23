(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CswaPortfolio = api;

  if (typeof document !== "undefined") {
    const gallery = document.querySelector("[data-cswa-gallery]");
    if (gallery) api.loadGalleryOverview(gallery);
    const detail = document.querySelector("[data-cswa-model-detail]");
    if (detail) api.loadModelDetail(detail);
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

  function modelImages(model) {
    const images = [...model.images];
    if (typeof model.referenceDrawingPath === "string" && model.referenceDrawingPath.trim()) {
      images.push({
        src: model.referenceDrawingPath,
        caption: `Reference Drawing — Practice Problem ${model.problemNumber.replace(/^PP/i, "")}`,
      });
    }
    return images;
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

  function renderLearningContent(container, text) {
    text.split(/\n\s*\n/).forEach((block) => {
      const headingMatch = block.match(/^(#{1,3})\s+(.+)$/);
      if (headingMatch) {
        const heading = document.createElement(headingMatch[1].length === 1 ? "h3" : headingMatch[1].length === 2 ? "h4" : "h5");
        heading.className = headingMatch[1].length === 3 ? "cswa-learning-subheading" : "cswa-learning-section-heading";
        heading.textContent = headingMatch[2];
        container.append(heading);
        return;
      }

      if (block === "---") {
        container.append(document.createElement("hr"));
        return;
      }

      const lines = block.split("\n");
      const isOrderedList = lines.every((line) => /^\d+\.\s+/.test(line));
      const isUnorderedList = lines.every((line) => /^-\s+/.test(line));
      if (isOrderedList || isUnorderedList) {
        const list = document.createElement(isOrderedList ? "ol" : "ul");
        list.className = "cswa-learning-list";
        lines.forEach((line) => {
          const item = document.createElement("li");
          const text = line.replace(isOrderedList ? /^\d+\.\s+/ : /^-\s+/, "");
          const parts = text.split(/(\*\*.+?\*\*)/g);
          parts.forEach((part) => {
            if (part.startsWith("**") && part.endsWith("**")) {
              const strong = document.createElement("strong");
              strong.textContent = part.slice(2, -2);
              item.append(strong);
            } else {
              item.append(document.createTextNode(part));
            }
          });
          list.append(item);
        });
        container.append(list);
        return;
      }

      const paragraph = document.createElement("p");
      const parts = block.split(/(\*\*.+?\*\*)/g);
      parts.forEach((part) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          const strong = document.createElement("strong");
          strong.textContent = part.slice(2, -2);
          paragraph.append(strong);
        } else {
          paragraph.append(document.createTextNode(part));
        }
      });
      container.append(paragraph);
    });
  }

  function createLearningPanels(model) {
    const wrapper = document.createElement("section");
    wrapper.className = "cswa-learning-panels";
    wrapper.setAttribute("aria-label", "Model workflow and engineering reflections");
    const sections = model.whatILearned.split(/\n\s*---\s*\n/);

    sections.forEach((sectionText) => {
      const match = sectionText.match(/^#\s+(.+?)(?:\n\n|$)([\s\S]*)$/);
      if (!match) return;
      const details = document.createElement("details");
      details.className = "cswa-learning";
      const summary = document.createElement("summary");
      summary.textContent = match[1];
      const content = document.createElement("div");
      content.className = "cswa-learning-content";
      renderLearningContent(content, match[2].trim());
      details.append(summary, content);
      wrapper.append(details);
    });

    if (Array.isArray(model.highlights) && model.highlights.length) {
      const section = sections.find((sectionText) => sectionText.startsWith("# Engineering Notes & Reflections"));
      const existing = [...wrapper.querySelectorAll("details")].find((details) => details.querySelector("summary")?.textContent === "Engineering Notes & Reflections");
      if (existing && section) {
        existing.querySelector("summary").textContent = "Modeling Highlights";
        const content = existing.querySelector(".cswa-learning-content");
        content.textContent = "";
        const list = document.createElement("ul");
        list.className = "cswa-learning-highlights";
        model.highlights.forEach((highlight) => {
          const item = document.createElement("li");
          const parts = highlight.split(/(\*\*.+?\*\*)/g);
          parts.forEach((part) => {
            if (part.startsWith("**") && part.endsWith("**")) {
              const strong = document.createElement("strong");
              strong.textContent = part.slice(2, -2);
              item.append(strong);
            } else {
              item.append(document.createTextNode(part));
            }
          });
          list.append(item);
        });
        content.append(list);
      }
    }

    return wrapper;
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
    const images = modelImages(model);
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
    image.style.maxWidth = "100%";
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
      activeIndex = (index + images.length) % images.length;
      const nextImage = images[activeIndex];
      image.classList.add("is-switching");
      window.setTimeout(() => {
        if (currentRequest !== imageRequest) return;
        image.src = nextImage.src;
        image.alt = `${model.problemNumber}: ${nextImage.caption}`;
        caption.textContent = nextImage.caption;
        openButton.setAttribute("aria-label", `Open ${model.problemNumber}, ${nextImage.caption}`);
        image.classList.remove("is-switching");
      }, 90);
      counter.textContent = `${activeIndex + 1} / ${images.length}`;
      thumbnails.querySelectorAll("button").forEach((button, index) => {
        const active = index === activeIndex;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-current", active ? "true" : "false");
      });
    };

    image.addEventListener("load", () => {
      if (image.naturalWidth && image.naturalHeight) {
        stage.style.aspectRatio = `${image.naturalWidth} / ${image.naturalHeight}`;
      }
    });

    images.forEach((imageData, index) => {
      const thumbnail = document.createElement("button");
      thumbnail.type = "button";
      thumbnail.className = "cswa-carousel-thumbnail";
      thumbnail.setAttribute("aria-label", `Show ${imageData.caption}`);
      const thumbnailImage = document.createElement("img");
      thumbnailImage.src = imageData.src;
      thumbnailImage.alt = "";
      thumbnailImage.loading = "lazy";
      thumbnailImage.decoding = "async";
      thumbnailImage.width = 108;
      thumbnailImage.height = 68;
      thumbnail.append(thumbnailImage);
      thumbnail.addEventListener("click", () => showImage(index));
      thumbnails.append(thumbnail);
    });

    previousButton.addEventListener("click", () => showImage(activeIndex - 1));
    nextButton.addEventListener("click", () => showImage(activeIndex + 1));
    openButton.addEventListener("click", () => openLightbox(images, activeIndex));
    carousel.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft" && images.length > 1) {
        event.preventDefault();
        showImage(activeIndex - 1);
      } else if (event.key === "ArrowRight" && images.length > 1) {
        event.preventDefault();
        showImage(activeIndex + 1);
      }
    });

    const singleImage = images.length === 1;
    toolbar.hidden = singleImage;
    thumbnails.hidden = singleImage;
    showImage(0);
    carousel.append(stage, caption, toolbar, thumbnails);
    return carousel;
  }

  function createModelCard(model, openLightbox, modelIndex = 0) {
    const article = document.createElement("article");
    article.className = "cswa-model-card";

    const header = document.createElement("header");
    header.className = "cswa-model-heading";
    const headingGroup = document.createElement("div");
    const problemNumber = document.createElement("p");
    problemNumber.className = "cswa-model-number";
    problemNumber.textContent = `${String(modelIndex + 1).padStart(2, "0")} / Practice Problem ${model.problemNumber.replace(/^PP/i, "")}`;
    const heading = document.createElement("h3");
    heading.textContent = model.title || `Practice Problem ${model.problemNumber}`;
    const difficulty = document.createElement("p");
    difficulty.className = "cswa-model-difficulty";
    difficulty.textContent = (model.difficulty || "").replace(" — ", " · ");
    headingGroup.append(problemNumber, heading);
    header.append(headingGroup, difficulty);

    const carousel = createCarousel(model, openLightbox);

    const information = document.createElement("section");
    information.className = "cswa-model-information";
    const volumeSection = document.createElement("div");
    volumeSection.className = "cswa-model-volume";
    const volumeHeading = document.createElement("h4");
    volumeHeading.textContent = "Volume Verification";
    const metrics = document.createElement("dl");
    metrics.className = "cswa-volume-metrics";
    const reference = positiveNumber(model.referenceVolume);
    const modeled = positiveNumber(model.modeledVolume);
    appendMetric(metrics, "Reference Volume", formatVolume(model.referenceVolume, model.volumeUnit));
    appendMetric(metrics, "Modeled Volume", formatVolume(model.modeledVolume, model.volumeUnit));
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
    information.append(volumeSection);

    const learning = createLearningPanels(model);

    article.append(header, carousel, information);
    article.append(learning);
    return article;
  }

  function createOverviewCard(model, modelIndex) {
    const card = document.createElement("a");
    card.className = "cswa-overview-card";
    card.href = model.detailPageUrl;
    card.setAttribute("aria-label", `View Practice Problem ${model.problemNumber}: ${model.title}`);

    const media = document.createElement("div");
    media.className = "cswa-overview-media";
    const image = document.createElement("img");
    image.src = model.images[0].src;
    image.alt = `${model.problemNumber}: ${model.images[0].caption}`;
    image.loading = "lazy";
    image.decoding = "async";
    media.append(image);

    const copy = document.createElement("div");
    copy.className = "cswa-overview-copy";
    const kicker = document.createElement("p");
    kicker.className = "card-kicker";
    kicker.textContent = `Practice Model ${modelIndex + 1}`;
    const heading = document.createElement("h3");
    heading.textContent = model.title;
    const description = document.createElement("p");
    description.textContent = model.galleryDescription || "";
    const action = document.createElement("span");
    action.className = "cswa-overview-action";
    action.textContent = "View Model";
    const arrow = document.createElement("span");
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "→";
    action.append(arrow);
    copy.append(kicker, heading, description, action);
    card.append(media, copy);
    return card;
  }

  function createMoreCard() {
    const card = document.createElement("div");
    card.className = "cswa-more-card";
    const plus = document.createElement("span");
    plus.className = "cswa-more-icon";
    plus.setAttribute("aria-hidden", "true");
    plus.textContent = "+";
    const heading = document.createElement("h3");
    heading.textContent = "More to Come";
    const copy = document.createElement("p");
    copy.textContent = "More models will be added as I continue working through CSWA practice problems.";
    card.append(plus, heading, copy);
    return card;
  }

  function renderGalleryOverview(container, models) {
    const readyModels = models.filter((model) => isModelReady(model) && typeof model.detailPageUrl === "string" && model.detailPageUrl);
    container.textContent = "";
    container.dataset.modelCount = String(readyModels.length);
    readyModels.forEach((model, index) => container.append(createOverviewCard(model, index)));
    container.append(createMoreCard());
  }

  function renderModelDetail(container, model, modelIndex = 0) {
    container.textContent = "";
    if (!model) {
      const message = document.createElement("p");
      message.className = "coming-note";
      message.textContent = "This practice model is not available.";
      container.append(message);
      return;
    }
    const openLightbox = initializeLightbox();
    container.append(createModelCard(model, openLightbox, modelIndex));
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
    readyModels.forEach((model, index) => container.append(createModelCard(model, openLightbox, index)));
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
      const drawingAvailable = typeof model.referenceDrawingPath !== "string" || !model.referenceDrawingPath.trim() || await imageAvailable(model.referenceDrawingPath);
      return images.every(Boolean) && drawingAvailable ? model : null;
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

  async function loadModels(dataUrl = DATA_URL) {
    const response = await fetch(dataUrl);
    if (!response.ok) throw new Error(`Unable to load ${dataUrl}`);
    const models = await response.json();
    if (!Array.isArray(models)) throw new TypeError("CSWA model data must be an array");
    return modelsWithAvailableImages(models);
  }

  async function loadGalleryOverview(container, dataUrl = DATA_URL) {
    try {
      renderGalleryOverview(container, await loadModels(dataUrl));
    } catch (error) {
      container.textContent = "";
      const message = document.createElement("p");
      message.className = "cswa-data-error";
      message.textContent = "The CSWA practice gallery could not be loaded. Please try again later.";
      container.append(message);
      console.error("Unable to load CSWA practice gallery", error);
    }
  }

  async function loadModelDetail(container, dataUrl = DATA_URL) {
    try {
      const id = container.dataset.cswaModelDetail;
      const models = await loadModels(dataUrl);
      const modelIndex = models.findIndex((model) => model.id === id);
      renderModelDetail(container, models[modelIndex], modelIndex < 0 ? 0 : modelIndex);
    } catch (error) {
      container.textContent = "";
      const message = document.createElement("p");
      message.className = "cswa-data-error";
      message.textContent = "This CSWA practice model could not be loaded. Please try again later.";
      container.append(message);
      console.error("Unable to load CSWA practice model", error);
    }
  }

  return {
    calculateRelativeError,
    formatRelativeError,
    formatVolume,
    isModelReady,
    modelImages,
    modelsWithAvailableImages,
    renderGallery,
    loadGallery,
    renderGalleryOverview,
    loadGalleryOverview,
    renderModelDetail,
    loadModelDetail,
  };
});
