/*
 * Charts for section 3 ("How AI Adoption Evolves Over Time").
 *
 * Data: Eurostat, isoc_eb_ai, prepared by scripts/prepare_data.py into
 *   data/ai_enterprises.csv  (country_code, country_name, year, size_class, value, flag)
 *
 * This file is loaded after js/charts.js and reuses its shared helpers and
 * settings: COLORS, SIZE_COLORS, SIZE_NAMES, EU, pct, createSvg, addLegend,
 * addTooltip, flagNote. Like in charts.js, every chart has its own function,
 * draws an SVG as wide as its container and is redrawn on window resize.
 */

// ---------------------------------------------------------------------------
// Settings for this section
// ---------------------------------------------------------------------------

// Countries in the line chart, each with its own colour. Colours are from the
// Okabe-Ito palette (colour-blind friendly) and were checked with a palette
// validator; every line is also labelled directly, so colour is never the
// only way to tell the lines apart. The EU average uses the dark site blue.
const LINE_COUNTRIES = {
  DK: "#d55e00", // vermillion (Denmark = highest value in 2025)
  DE: "#009e73", // bluish green
  IT: "#cc79a7", // reddish purple
  RO: "#e69f00", // orange
};

// Size classes shown in the boxplot, from small to large
const BOX_SIZES = ["10-49", "50-249", "GE250"];
const BOX_SIZE_NAMES = {
  "10-49": "Small (10–49)",
  "50-249": "Medium (50–249)",
  GE250: "Large (250+)",
};
// Shorter names for narrow screens (phones)
const BOX_SIZE_SHORT = { "10-49": "Small", "50-249": "Medium", GE250: "Large" };

// Ridgeline plot: bandwidth of the kernel density estimate in percentage
// points. With only 27 values per year a smaller value gives a bumpy curve
// (one bump per country), a larger one hides the shape. 3 pp is in between
// and the same for every year, so the curves can be compared.
const BANDWIDTH = 3;

// Tooltip text for one data row
function rowTooltip(d) {
  return `<strong>${d.country_name}</strong>, ${d.year}<br>${pct(d.value)} of enterprises use AI${flagNote(d)}`;
}

// ---------------------------------------------------------------------------
// Chart 7: line chart - AI use over time (EU + selected countries)
// ---------------------------------------------------------------------------

function drawLineChart(data) {
  const all = data.filter((d) => d.size_class === "GE10");
  const years = Array.from(new Set(all.map((d) => d.year))).sort();

  // EU first, then the countries; one object per line: { geo, name, color, values }
  const lines = [EU, ...Object.keys(LINE_COUNTRIES)].map((geo) => {
    const values = all.filter((d) => d.country_code === geo).sort((a, b) => a.year - b.year);
    return {
      geo,
      name: values[0].country_name,
      color: geo === EU ? COLORS.main : LINE_COUNTRIES[geo],
      values,
    };
  });

  const height = 380;
  const { svg, width } = createSvg("#chart-line", height);
  // Right margin leaves room for the country names at the end of each line
  const margin = { top: 20, right: width < 500 ? 85 : 110, bottom: 45, left: 50 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;

  // Years on a linear scale, so the missing year 2022 keeps its place
  const x = d3
    .scaleLinear()
    .domain([years[0], years[years.length - 1]])
    .range([0, innerWidth]);
  const y = d3.scaleLinear().domain([0, 45]).range([innerHeight, 0]);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // Grey band for 2022: no survey that year
  const allYears = d3.range(years[0], years[years.length - 1] + 1);
  const missing = allYears.filter((yr) => !years.includes(yr));
  missing.forEach((yr) => {
    g.append("rect")
      .attr("x", x(yr - 0.5))
      .attr("width", x(yr + 0.5) - x(yr - 0.5))
      .attr("y", 0)
      .attr("height", innerHeight)
      .attr("fill", "#eef1f5");
    g.append("text")
      .attr("class", "axis-label")
      .attr("x", x(yr))
      .attr("y", 14)
      .attr("text-anchor", "middle")
      .text("no survey");
  });

  // Horizontal grid lines and y axis
  g.append("g").attr("class", "grid").call(d3.axisLeft(y).ticks(5).tickSize(-innerWidth).tickFormat(""));
  g.append("g")
    .attr("class", "axis")
    .call(d3.axisLeft(y).ticks(5).tickFormat((d) => d + "%"))
    .call((axis) => axis.select(".domain").remove());

  // x axis: one tick per calendar year (2022 included, it is just empty)
  g.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).tickValues(allYears).tickFormat(d3.format("d")));

  g.append("text")
    .attr("class", "axis-label")
    .attr("x", innerWidth)
    .attr("y", innerHeight + 38)
    .attr("text-anchor", "end")
    .text("Year");
  g.append("text")
    .attr("class", "axis-label")
    .attr("transform", "rotate(-90)") // vertical text, centred along the y axis
    .attr("x", -innerHeight / 2)
    .attr("y", -40)
    .attr("text-anchor", "middle")
    .text("% of enterprises using AI");

  // Line generator. `defined` breaks the line where the previous survey year
  // is missing, so we never draw (interpolate) across 2022.
  const line = d3
    .line()
    .defined((d) => d !== null)
    .x((d) => x(d.year))
    .y((d) => y(d.value));

  // Put a `null` between two values that are not in consecutive years
  function withGaps(values) {
    const out = [];
    values.forEach((d, i) => {
      if (i > 0 && d.year - values[i - 1].year > 1) out.push(null);
      out.push(d);
    });
    return out;
  }

  // Draw the EU line last, so it lies on top of the countries
  const drawOrder = [...lines.slice(1), lines[0]];

  g.selectAll("path.line")
    .data(drawOrder)
    .join("path")
    .attr("class", "line")
    .attr("fill", "none")
    .attr("stroke", (l) => l.color)
    .attr("stroke-width", (l) => (l.geo === EU ? 3.5 : 2))
    .attr("stroke-linejoin", "round")
    .attr("stroke-linecap", "round")
    .attr("d", (l) => line(withGaps(l.values)));

  // A dot at every survey year (white ring so overlapping dots stay visible)
  const dots = g
    .selectAll("circle.dot")
    .data(drawOrder.flatMap((l) => l.values.map((v) => ({ ...v, color: l.color }))))
    .join("circle")
    .attr("class", "dot")
    .attr("cx", (d) => x(d.year))
    .attr("cy", (d) => y(d.value))
    .attr("r", (d) => (d.country_code === EU ? 5.5 : 4.5))
    .attr("fill", (d) => d.color)
    .attr("stroke", "white")
    .attr("stroke-width", 2);

  addTooltip(dots, rowTooltip);

  // Direct labels at the end of each line instead of a legend. If two labels
  // would overlap, the lower one is pushed down (at least 15px apart).
  const labels = lines
    .map((l) => {
      const last = l.values[l.values.length - 1];
      return { ...l, last, y: y(last.value) };
    })
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) {
    labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 15);
  }

  g.selectAll("text.line-label")
    .data(labels)
    .join("text")
    .attr("class", "value-label")
    .attr("x", innerWidth + 10)
    .attr("y", (l) => l.y)
    .attr("dy", "0.35em")
    .style("font-weight", (l) => (l.geo === EU ? 700 : 400))
    .text((l) => `${l.name} ${d3.format(".0f")(l.last.value)}%`);
}

// ---------------------------------------------------------------------------
// Chart 8: boxplot with jittered points - distribution per size class
// ---------------------------------------------------------------------------

// Five numbers for one boxplot: quartiles, median and whiskers.
// Whiskers go to the most extreme value within 1.5 x IQR of the box.
function boxStats(values) {
  const sorted = values.slice().sort(d3.ascending);
  const q1 = d3.quantile(sorted, 0.25);
  const median = d3.quantile(sorted, 0.5);
  const q3 = d3.quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const low = d3.min(sorted.filter((v) => v >= q1 - 1.5 * iqr));
  const high = d3.max(sorted.filter((v) => v <= q3 + 1.5 * iqr));
  return { q1, median, q3, low, high };
}

function drawBoxplot(data, year) {
  const rows = data.filter((d) => d.year === year && BOX_SIZES.includes(d.size_class));
  const countries = rows.filter((d) => d.country_code !== EU); // EU average is not a country
  const euRows = rows.filter((d) => d.country_code === EU);

  const height = 400;
  const { container, svg, width } = createSvg("#chart-box", height);
  const margin = { top: 20, right: 15, bottom: 45, left: 50 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;

  addLegend(container, [
    { label: "One EU country", color: "rgba(74, 79, 85, 0.55)", dot: true },
    { label: "EU-27 average (dashed line)", color: COLORS.accent },
  ]);

  const x = d3.scaleBand().domain(BOX_SIZES).range([0, innerWidth]).paddingInner(0.3).paddingOuter(0.2);
  const y = d3.scaleLinear().domain([0, 100]).range([innerHeight, 0]);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  g.append("g").attr("class", "grid").call(d3.axisLeft(y).ticks(5).tickSize(-innerWidth).tickFormat(""));
  g.append("g")
    .attr("class", "axis")
    .call(d3.axisLeft(y).ticks(5).tickFormat((d) => d + "%"))
    .call((axis) => axis.select(".domain").remove());
  g.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).tickSize(0).tickPadding(8).tickFormat((s) => (width < 500 ? BOX_SIZE_SHORT[s] : BOX_SIZE_NAMES[s])))
    .call((axis) => axis.select(".domain").remove());

  g.append("text")
    .attr("class", "axis-label")
    .attr("x", innerWidth)
    .attr("y", innerHeight + 38)
    .attr("text-anchor", "end")
    .text("Enterprise size (number of employees)");
  g.append("text")
    .attr("class", "axis-label")
    .attr("transform", "rotate(-90)") // vertical text, centred along the y axis
    .attr("x", -innerHeight / 2)
    .attr("y", -40)
    .attr("text-anchor", "middle")
    .text("% of enterprises using AI");

  // Box width: at most 90px, so the boxes do not get huge on wide screens
  const boxWidth = Math.min(x.bandwidth(), 90);

  BOX_SIZES.forEach((size) => {
    const values = countries.filter((d) => d.size_class === size).map((d) => d.value);
    const s = boxStats(values);
    const cx = x(size) + x.bandwidth() / 2;
    const box = g.append("g").attr("class", "box");

    // Whisker (vertical line) with short caps
    box.append("line").attr("x1", cx).attr("x2", cx).attr("y1", y(s.low)).attr("y2", y(s.high)).attr("stroke", "#7a8699");
    [s.low, s.high].forEach((v) => {
      box.append("line")
        .attr("x1", cx - boxWidth / 4)
        .attr("x2", cx + boxWidth / 4)
        .attr("y1", y(v))
        .attr("y2", y(v))
        .attr("stroke", "#7a8699");
    });

    // Box from Q1 to Q3, lightly filled in the colour of the size class
    box.append("rect")
      .attr("x", cx - boxWidth / 2)
      .attr("width", boxWidth)
      .attr("y", y(s.q3))
      .attr("height", y(s.q1) - y(s.q3))
      .attr("rx", 3)
      .attr("fill", SIZE_COLORS[size])
      .attr("fill-opacity", 0.25)
      .attr("stroke", SIZE_COLORS[size])
      .attr("stroke-width", 1.5);

    // Median line
    box.append("line")
      .attr("x1", cx - boxWidth / 2)
      .attr("x2", cx + boxWidth / 2)
      .attr("y1", y(s.median))
      .attr("y2", y(s.median))
      .attr("stroke", COLORS.main)
      .attr("stroke-width", 3);

    // Invisible rectangle over the box: tooltip with the five numbers
    const hit = box.append("rect")
      .attr("x", cx - boxWidth / 2)
      .attr("width", boxWidth)
      .attr("y", y(s.high))
      .attr("height", y(s.low) - y(s.high))
      .attr("fill", "transparent");
    addTooltip(
      hit,
      () =>
        `<strong>${BOX_SIZE_NAMES[size]}</strong>, ${year}<br>` +
        `Median country: ${pct(s.median)}<br>Middle half: ${pct(s.q1)} – ${pct(s.q3)}<br>` +
        `<span class="muted">${values.length} EU countries</span>`
    );

    // EU-27 average as a dashed line that sticks out of the box on the right,
    // with a small label, so it stays visible when it is close to the median
    const eu = euRows.find((d) => d.size_class === size);
    box.append("line")
      .attr("x1", cx - boxWidth / 2)
      .attr("x2", cx + boxWidth / 2 + 14)
      .attr("y1", y(eu.value))
      .attr("y2", y(eu.value))
      .attr("stroke", COLORS.accent)
      .attr("stroke-width", 2)
      .attr("stroke-dasharray", "5 3")
      .attr("pointer-events", "none");
    // (on phones there is no room for the label; the legend explains the line)
    if (width >= 500) {
      box.append("text")
        .attr("class", "value-label")
        .attr("x", cx + boxWidth / 2 + 18)
        .attr("y", y(eu.value))
        .attr("dy", "0.35em")
        .text("EU " + d3.format(".0f")(eu.value) + "%");
    }
  });

  // One dot per country with a small random horizontal shift ("jitter"), so
  // countries with similar values do not hide each other. d3.randomLcg with a
  // fixed seed makes the jitter the same every time the chart is drawn.
  const random = d3.randomUniform.source(d3.randomLcg(42))(-boxWidth / 2.5, boxWidth / 2.5);
  const dots = g
    .selectAll("circle.dot")
    .data(countries)
    .join("circle")
    .attr("class", "dot")
    .attr("cx", (d) => x(d.size_class) + x.bandwidth() / 2 + random())
    .attr("cy", (d) => y(d.value))
    .attr("r", 4.5)
    .attr("fill", "#4a4f55")
    .attr("fill-opacity", 0.55)
    .attr("stroke", "white")
    .attr("stroke-width", 1);

  addTooltip(dots, (d) => `<strong>${d.country_name}</strong>, ${BOX_SIZE_NAMES[d.size_class]}<br>${pct(d.value)} use AI (${d.year})${flagNote(d)}`);
}

// ---------------------------------------------------------------------------
// Chart 9 (extra): ridgeline plot - distribution of countries per year
// ---------------------------------------------------------------------------

// Gaussian kernel density estimate. Shares cannot be below 0%, so each value
// is mirrored at 0 ("reflection"); otherwise part of the curve would lie
// below 0% and the curve would be cut off at the axis.
function density(values, bandwidth, xs) {
  const kernel = (u) => Math.exp(-0.5 * u * u) / Math.sqrt(2 * Math.PI);
  return xs.map((xv) => [
    xv,
    d3.sum(values, (v) => kernel((xv - v) / bandwidth) + kernel((xv + v) / bandwidth)) / (values.length * bandwidth),
  ]);
}

function drawRidgeline(data) {
  const all = data.filter((d) => d.size_class === "GE10" && d.country_code !== EU);
  const years = Array.from(new Set(all.map((d) => d.year))).sort(); // oldest first = top

  const rowHeight = 70; // distance between two baselines
  const overlap = 1.4; // the highest curve is 1.4 rows tall, so curves overlap a little
  const margin = { top: rowHeight * (overlap - 1) + 10, right: 20, bottom: 45 };
  const innerHeight = years.length * rowHeight;
  const height = innerHeight + margin.top + margin.bottom;

  const { svg, width } = createSvg("#chart-ridgeline", height);
  margin.left = width < 500 ? 45 : 60;
  const innerWidth = width - margin.left - margin.right;

  const x = d3.scaleLinear().domain([0, 50]).range([0, innerWidth]);
  // Baseline of each year's row
  const yRow = d3.scaleBand().domain(years).range([0, innerHeight]);
  const baseline = (yr) => yRow(yr) + rowHeight;

  // Density for every year, computed at 0, 0.5, 1, ... 50 %
  const xs = d3.range(0, 50.01, 0.5);
  const ridges = years.map((yr) => {
    const rows = all.filter((d) => d.year === yr);
    return { year: yr, rows, curve: density(rows.map((d) => d.value), BANDWIDTH, xs) };
  });

  // Same height scale for all years, so the areas are comparable
  const maxDensity = d3.max(ridges, (r) => d3.max(r.curve, (p) => p[1]));
  const yDensity = d3.scaleLinear().domain([0, maxDensity]).range([0, rowHeight * overlap]);

  // Sequential blues: older years light, newer years dark
  const color = d3
    .scaleOrdinal()
    .domain(years)
    .range(d3.quantize(d3.interpolateRgb("#a9cdf2", COLORS.main), years.length));

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // Vertical grid lines and x axis at the bottom
  const ticks = x.ticks(Math.max(2, Math.floor(innerWidth / 80)));
  g.append("g")
    .attr("class", "grid")
    .attr("transform", `translate(0,${-margin.top})`)
    .call(d3.axisBottom(x).tickValues(ticks).tickSize(innerHeight + margin.top).tickFormat(""));
  g.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).tickValues(ticks).tickFormat((d) => d + "%"));
  g.append("text")
    .attr("class", "axis-label")
    .attr("x", innerWidth)
    .attr("y", innerHeight + 38)
    .attr("text-anchor", "end")
    .text(width < 500 ? "% of enterprises using AI" : "% of enterprises using AI (one value per EU country)");

  const area = d3
    .area()
    .x((p) => x(p[0]))
    .y0(0)
    .y1((p) => -yDensity(p[1]))
    .curve(d3.curveBasis);

  // One <g> per year, moved to its baseline. Drawn from top to bottom, so
  // each newer curve lies in front of the tail of the year above it.
  const rowsG = g
    .selectAll("g.ridge")
    .data(ridges)
    .join("g")
    .attr("class", "ridge")
    .attr("transform", (r) => `translate(0,${baseline(r.year)})`);

  rowsG
    .append("path")
    .attr("d", (r) => area(r.curve))
    .attr("fill", (r) => color(r.year))
    .attr("fill-opacity", 0.85)
    .attr("stroke", "white") // white outline keeps overlapping curves apart
    .attr("stroke-width", 2);

  rowsG.append("line").attr("x1", 0).attr("x2", innerWidth).attr("stroke", "#c9d0da");

  // Year label on the left of each baseline
  rowsG
    .append("text")
    .attr("class", "axis-label")
    .attr("x", -8)
    .attr("y", -4)
    .attr("text-anchor", "end")
    .style("font-weight", 500)
    .text((r) => r.year);

  // Median of each year as a short vertical white line inside the curve
  rowsG.each(function (r) {
    const med = d3.median(r.rows, (d) => d.value);
    const medDensity = density(r.rows.map((d) => d.value), BANDWIDTH, [med])[0][1];
    d3.select(this)
      .append("line")
      .attr("x1", x(med))
      .attr("x2", x(med))
      .attr("y1", 0)
      .attr("y2", -yDensity(medDensity))
      .attr("stroke", "white")
      .attr("stroke-width", 2)
      .attr("stroke-dasharray", "3 2");
  });

  // Rug: one small tick per country, just above the baseline of its own year
  // (inside its own curve, so it is clear which year it belongs to and it
  // does not collide with the x axis). The ticks are drawn after all curves,
  // so the next year's curve does not cover them; a white line behind each
  // tick keeps it visible on dark fills.
  const rug = g
    .selectAll("g.rug")
    .data(ridges.flatMap((r) => r.rows))
    .join("g")
    .attr("class", "rug")
    .attr("transform", (d) => `translate(${x(d.value)},${baseline(d.year)})`);
  rug.append("line").attr("y1", -10).attr("y2", -1).attr("stroke", "white").attr("stroke-width", 3.5);
  rug.append("line").attr("y1", -10).attr("y2", -1).attr("stroke", "#25282a").attr("stroke-width", 1.5);
  // Wider invisible target for hover / tap
  rug.append("rect").attr("x", -4).attr("y", -12).attr("width", 8).attr("height", 12).attr("fill", "transparent");
  addTooltip(rug, rowTooltip);
}

// ---------------------------------------------------------------------------
// Load the data and draw the charts of this section
// ---------------------------------------------------------------------------

d3.csv("data/ai_enterprises.csv", (d) => ({ ...d, year: +d.year, value: +d.value }))
  .then((data) => {
    const years = Array.from(new Set(data.map((d) => d.year))).sort();

    // Year selection for the boxplot (newest year preselected)
    const select = d3.select("#box-year");
    select
      .selectAll("option")
      .data(years.slice().reverse())
      .join("option")
      .attr("value", (yr) => yr)
      .text((yr) => yr);
    select.on("change", () => drawBoxplot(data, +select.property("value")));

    function drawAll() {
      drawLineChart(data);
      drawBoxplot(data, +select.property("value"));
      drawRidgeline(data);
    }

    drawAll();

    // Redraw when the window width changes (same approach as in charts.js)
    let lastWidth = window.innerWidth;
    let timer;
    window.addEventListener("resize", () => {
      if (window.innerWidth === lastWidth) return;
      lastWidth = window.innerWidth;
      clearTimeout(timer);
      timer = setTimeout(drawAll, 200);
    });
  })
  .catch((error) => {
    console.error(error);
    d3.selectAll("#over-time .chart").html('<p class="placeholder">The data could not be loaded.</p>');
  });
