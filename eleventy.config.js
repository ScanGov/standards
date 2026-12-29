import {
  IdAttributePlugin,
  InputPathToUrlTransformPlugin,
  HtmlBasePlugin,
} from '@11ty/eleventy'
import { feedPlugin } from '@11ty/eleventy-plugin-rss'
import pluginSyntaxHighlight from '@11ty/eleventy-plugin-syntaxhighlight'
import pluginNavigation from '@11ty/eleventy-navigation'
import Image from '@11ty/eleventy-img'
import { EleventyRenderPlugin } from '@11ty/eleventy'
import pluginFilters from './_config/filters.js'
import { getData } from './scripts/getdata.js';
import fontAwesomePlugin from "@11ty/font-awesome";
import { PurgeCSS } from 'purgecss'
import CleanCSS from "clean-css";
import htmlmin from "html-minifier-terser";
import * as fs from 'fs';
import { execSync } from "child_process";
import plainLanguage from './_config/plain-language.js'


/** @param {import("@11ty/eleventy").UserConfig} eleventyConfig */
export default async function (eleventyConfig) {
  // {% abbr %} and {% term %} shortcodes (WCAG 3.1.3, 3.1.4)
  eleventyConfig.addPlugin(plainLanguage)
  let auditsFile = 'https://github.com/ScanGov/data/raw/refs/heads/main/standards/audits.json';
  const audits = await getData(auditsFile, true);

  // Rebuild scripts/bundle.css from its sources before every build (and
  // every --serve rebuild), so editing public/css/scangov.css can never
  // serve a stale inlined <style> block again - the cssinliner transform
  // below reads bundle.css from disk, and previously required someone to
  // remember to run `npm run concat:css` by hand first.
  const { scripts: pkgScripts } = JSON.parse(fs.readFileSync('./package.json', 'utf8'));
  eleventyConfig.on('eleventy.before', () => {
    execSync(pkgScripts['concat:css'], { stdio: 'inherit' });
  });
  eleventyConfig.addWatchTarget('public/css/*.css');

  eleventyConfig.addPlugin(fontAwesomePlugin);

  // Drafts, see also _data/eleventyDataSchema.js
  eleventyConfig.addPreprocessor('drafts', '*', (data, content) => {
    if (data.draft && process.env.ELEVENTY_RUN_MODE === 'build') {
      return false
    }
  })

  // Copy the contents of the `public` folder to the output folder
  // For example, `./public/css/` ends up in `_site/css/`
  eleventyConfig
    .addPassthroughCopy({
      './public/': '/',
      CNAME: 'CNAME',
    })
    .addPassthroughCopy('./content/feed/pretty-atom-feed.xsl')

  // Run Eleventy when these files change:
  // https://www.11ty.dev/docs/watch-serve/#add-your-own-watch-targets

  // Watch content images for the image pipeline.
  eleventyConfig.addWatchTarget('content/**/*.{svg,webp,png,jpeg}')

  // Per-page bundles, see https://github.com/11ty/eleventy-plugin-bundle
  // Adds the {% css %} paired shortcode
  eleventyConfig.addBundle('css', {
    toFileDirectory: 'dist',
  })
  // Adds the {% js %} paired shortcode
  eleventyConfig.addBundle('js', {
    toFileDirectory: 'dist',
  })

  // Official plugins
  eleventyConfig.addPlugin(pluginSyntaxHighlight, {
    preAttributes: { tabindex: 0 },
  })
  eleventyConfig.addPlugin(pluginNavigation)
  eleventyConfig.addPlugin(HtmlBasePlugin)
  eleventyConfig.addPlugin(InputPathToUrlTransformPlugin)

  // Filters
  eleventyConfig.addPlugin(pluginFilters)

  eleventyConfig.addPlugin(IdAttributePlugin, {
    // by default we use Eleventy’s built-in `slugify` filter:
    // slugify: eleventyConfig.getFilter("slugify"),
    // selector: "h1,h2,h3,h4,h5,h6", // default
  })

  // Responsive, optimized <picture> output (webp + original-format
  // fallback, multiple widths, explicit width/height to avoid layout
  // shift) for images referenced via the imgOg frontmatter field —
  // see _includes/image.html. Source images live in public/assets/img/
  // posts/ (passthrough-copied as-is too, for OG/social meta tags,
  // which need one fixed image, not a responsive set).
  eleventyConfig.addAsyncShortcode('optimizedImage', async function (src, alt, cssClass) {
    let metadata = await Image(src, {
      widths: [400, 800, 1200, null],
      formats: ['webp', null],
      outputDir: './_site/assets/img/optimized/',
      urlPath: '/assets/img/optimized/',
      sharpPngOptions: { compressionLevel: 9 },
    });

    return Image.generateHTML(metadata, {
      alt,
      loading: 'lazy',
      decoding: 'async',
      class: cssClass,
      sizes: '(min-width: 992px) 800px, 100vw',
    });
  })

  eleventyConfig.addShortcode('currentBuildDate', () => {
    return new Date().toISOString()
  })

  // YouTube embed via lite-youtube-embed (public/js/lite-yt-embed.js,
  // public/css/lite-yt-embed.css), the same as docs and scangov-com: a poster
  // image and a labelled play button on load, YouTube's iframe only after the
  // click, so accessibility audits see one button instead of YouTube's
  // player internals.
  //   {% youtube id, title, "ratio ratio-16x9 border" %}
  eleventyConfig.addShortcode('youtube', (id, title, classes = '') => {
    const attr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const wrapper = classes ? ` class="${attr(classes)}"` : '';
    return `<link rel="stylesheet" href="/css/lite-yt-embed.css"><div${wrapper}><lite-youtube videoid="${attr(id)}" playlabel="Play: ${attr(title)}" params="modestbranding=1&amp;rel=0"></lite-youtube></div><script type="module" src="/js/lite-yt-embed.js"></script>`;
  });

  eleventyConfig.addShortcode('thisYear', () => {
    return new Date().getFullYear();
  })

  eleventyConfig.addFilter('standardFormatDate', (time) => {
    return new Date(time).toLocaleDateString('en-US', {
      timeZone: 'America/Los_Angeles',
    })
  })

  eleventyConfig.addFilter('scanResultWriteUp', (log, scorekey) => {
    let scoreAttributeCount = 0
    let numCorrect = 0
    let attributesToCheck = []
    for (var a in audits[scorekey].attributes) {
      attributesToCheck.push(audits[scorekey].attributes[a].key)
    }
    for (var attr in log) {
      if (attributesToCheck.indexOf(attr) > -1) {
        if (log[attr]) {
          numCorrect++
        }
        scoreAttributeCount++
      }
    }
    let score = Math.round((numCorrect / scoreAttributeCount) * 100)
    return `Grade: ${gradeThis(
      score,
    )} / Score: ${score}% (${numCorrect} of ${scoreAttributeCount} tags)`
  })

  function writeStatusIconsForAttribute(log, scorekey) {
    let output = ''
    let attributesToCheck = []
    for (var a in audits[scorekey].attributes) {
      attributesToCheck.push(audits[scorekey].attributes[a].key)
    }
    for (var attr in log) {
      if (attributesToCheck.indexOf(attr) > -1) {
        let attrDisplayName = attr
        audits[scorekey].attributes.forEach((attrEl) => {
          if (attrEl.key === attr) {
            attrDisplayName = attrEl.displayName
          }
        })
        if (log[attr]) {
          output += ` <span title="${attrDisplayName} (${scorekey})"><i class="fa-solid fa-circle-check text-success" >check</i></span>`
        } else {
          output += ` <span title="${attrDisplayName} (${scorekey})"><i class="fa-solid fa-circle-xmark text-danger">x</i></span>`
        }
      }
    }
    return output
  }
  eleventyConfig.addFilter('auditStatusIcons', (log, scorekey) => {
    let output = writeStatusIconsForAttribute(log, scorekey)
    return output
  })

  eleventyConfig.addFilter('allAuditStatusIcons', (domainData) => {
    let output = ''
    if (domainData.status !== 200) {
      output = `<span title="Inaccessible (status 500)"><i class="fa-solid fa-circle-exclamation text-warning">!</i></span>`
    } else {
      for (var a in audits) {
        output += writeStatusIconsForAttribute(domainData[a], a)
      }
    }
    return output
  })

  eleventyConfig.addFilter('averageElements', (data) => {
    let elementTally = 0
    let respondingDomains = 0
    let overallPossibleElements = data[0].overallPossibleScore
    data.forEach((d) => {
      if (d.status === 200) {
        elementTally += d.overallScoreCount
        respondingDomains++
      }
    })
    let averageElements = Math.round(elementTally / respondingDomains)
    return `${averageElements} out of ${overallPossibleElements} elements`
  })

  eleventyConfig.addFilter('averageGrade', (data) => {
    let score = scoreCalc(data)
    let grade = gradeThis(score)
    return grade
  })

  function scoreCalc(data) {
    let totalScore = 0
    let respondingDomains = 0
    data.forEach((d) => {
      if (d.status === 200) {
        totalScore += d.overallScore
        respondingDomains++
      }
    })
    let averageScore = Math.round(totalScore / respondingDomains)
    return averageScore
  }

  eleventyConfig.addFilter('averageScore', (data) => {
    let output = scoreCalc(data)
    return output
  })

  eleventyConfig.addFilter('specificAverageScore', (data, attribute = null) => {
    if (!attribute) {
      return scoreCalc(data)
    } else {
      let totalScores = 0
      let totalItems = 0
      data.forEach((d) => {
        if (d.status === 200) {
          totalScores += d.scores[attribute].score
          totalItems++
        }
      })
      return Math.round(totalScores / totalItems)
    }
  })

  eleventyConfig.addFilter('specificAverageElements', (data, attribute) => {
    let elementTally = 0
    let respondingDomains = 0
    let overallPossibleElements = 0

    for (var attr in audits[attribute].attributes) {
      overallPossibleElements++
    }
    data.forEach((d) => {
      if (d.status === 200) {
        for (var attr in audits[attribute].attributes) {
          let key = audits[attribute].attributes[attr].key
          if (d[attribute][key] === true) {
            elementTally++
          }
        }
        respondingDomains++
      }
    })
    let averageElements = Math.round(elementTally / respondingDomains)
    return `${averageElements} out of ${overallPossibleElements} elements`
  })

  eleventyConfig.addFilter('averageColor', (data) => {
    return gradeColor(scoreCalc(data))
  })

  eleventyConfig.addFilter('logger', (obj) => {
    console.log('logger output:',obj);
    return '';
  })

  eleventyConfig.addFilter('timeSort', (logs) => {
    if (logs) {
      return logs.sort((a, b) => b.time - a.time)
    }
    return []
  })

  eleventyConfig.addPlugin(EleventyRenderPlugin)

  eleventyConfig.addFilter('gradify', (score) => {
    return gradeThis(score)
  })

  function gradeThis(score) {
    if (score >= 90) return 'A'
    if (score >= 80) return 'B'
    if (score >= 70) return 'C'
    if (score >= 60) return 'D'
    return 'F'
  }

  eleventyConfig.addFilter('percentify', (score) => {
    return Math.round(score) + '%'
  })

  function gradeColor(score) {
    if (score >= 90) return 'success'
    if (score >= 70) return 'warning'
    return 'danger'
  }

  eleventyConfig.addFilter('colorify', (score) => {
    return gradeColor(score)
  })

  eleventyConfig.addFilter('encodeParameter', (param) => {
    return encodeURIComponent(param.trim());
  })


  eleventyConfig.addFilter('safeHtml', (content) => {
    if (!content) return '';
    // Convert backtick-wrapped content to <code> with escaped HTML inside
    return content.replace(/`([^`]*)`/g, (match, inner) => {
      const escaped = inner.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `<code>${escaped}</code>`;
    });
  });

  eleventyConfig.addFilter("cssmin", function (code) {
		return new CleanCSS({}).minify(code).styles;
	});

  // Code blocks can scroll sideways, so each <pre> takes keyboard focus to
  // let keyboard users scroll it (WCAG 2.1.1).
  eleventyConfig.addTransform("focusable-pre", function (content) {
    if ((this.page.outputPath || "").endsWith(".html")) {
      return content.replace(/<pre(?=[\s>])(?![^>]*\btabindex=)/g, '<pre tabindex="0"');
    }
    return content;
  });

  eleventyConfig.addTransform("cssinliner", async function (content) {
		if ((this.page.outputPath || "").endsWith(".html")) {

            const purgeCSSResults = await new PurgeCSS().purge({
                content: [
                    {
                        raw: content,
                        extension: 'html' // Indicate the content type
                    }
                ],
                css: ['scripts/bundle.css'],
            })

            let minifiedCSS = new CleanCSS({}).minify(purgeCSSResults[0].css).styles;
			return content.replace('<!--put inlined css here-->',`<style>${minifiedCSS}</style>`);
		}

		// If not an HTML output, return content as-is
		return content;
	});

  eleventyConfig.addTransform("htmlmin", async function (content) {
		if ((this.page.outputPath || "").endsWith(".html")) {

			let minified = htmlmin.minify(content, {
				useShortDoctype: true,
				removeComments: true,
				collapseWhitespace: true,
			});

			return minified;
		}

		// If not an HTML output, return content as-is
		return content;
	});
  
  // Features to make your build faster (when you need them)

  // If your passthrough copy gets heavy and cumbersome, add this line
  // to emulate the file copy on the dev server. Learn more:
  // https://www.11ty.dev/docs/copy/#emulate-passthrough-copy-during-serve

  // eleventyConfig.setServerPassthroughCopyBehavior("passthrough");
}

export const config = {
  // Control which files Eleventy will process
  // e.g.: *.md, *.njk, *.html, *.liquid
  templateFormats: ['md', 'njk', 'html', 'liquid', '11ty.js'],

  // Pre-process *.md files with: (default: `liquid`)
  markdownTemplateEngine: 'njk',

  // Pre-process *.html files with: (default: `liquid`)
  htmlTemplateEngine: 'njk',

  // These are all optional:
  dir: {
    input: 'content', // default: "."
    includes: '../_includes', // default: "_includes" (`input` relative)
    data: '../_data', // default: "_data" (`input` relative)
    output: '_site',
  },
}
