(() => {
  "use strict";


  const forms = document.querySelectorAll(".needs-validation");


  Array.from(forms).forEach((form) => {
    form.addEventListener(
      "submit",
      (event) => {
        if (!form.checkValidity()) {
          event.preventDefault();
          event.stopPropagation();
        }

        form.classList.add("was-validated");
      },
      false,
    );
  });
})();


// Scroll

function scrollFilters(value) {
  const filters = document.getElementById("filters");

  filters.scrollBy({
    left: value,
    behavior: "smooth",
  });
}
