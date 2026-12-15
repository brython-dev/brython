// creation of a SVG element
(function($B) {

var _b_ = $B.builtins
var TagSum = $B.TagSum // defined in py_dom.js

var $svgNS = "http://www.w3.org/2000/svg"
var $xlinkNS = "http://www.w3.org/1999/xlink"

function makeTagDict(tagName) {
    // return the dictionary for the class associated with tagName
    var dict = $B.make_type(tagName, [$B.DOMNode])

    dict.tp_init = function() {
        var $ = $B.args('__init__', 1, {self: null}, arguments, null,
                      'args', 'kw'),
            self = $.self,
            args = $.args
        if (args.length == 1) {
            var first = args[0]
            if ($B.$isinstance(first, [_b_.str, _b_.int, _b_.float])) {
                self.appendChild(document.createTextNode(_b_.str.$factory(first)))
            } else if ($B.exact_type(first, TagSum)) {
                for (var i = 0, len = first.children.length; i < len; i++) {
                    self.appendChild(first.children[i].elt)
                }
            } else { // argument is another DOMNode instance
                try {
                    self.appendChild(first.elt)
                } catch (err) {
                    $B.RAISE(_b_.ValueError, 'wrong element ' + first)
                }
            }
        }

        // attributes
        for (let [k, v] of $B.dict_key_values($.kw)) {
            // keyword arguments
            let arg = k,
                value = $B.pyobj2jsobj(v)
            if (arg.toLowerCase().substr(0,2) == "on") {
                // Event binding passed as argument "onclick", "onfocus"...
                // Better use method bind of DOMNode objects
                $B.DOMNode.tp_funcs.bind(self,
                                arg.toLowerCase().substr(2),
                                value)
            } else if (arg.toLowerCase() == "style") {
                $B.$setattr(self, 'style', v) // pass original Python value
            } else if (arg.toLowerCase().indexOf("href") !== -1) { // xlink:href
                self.setAttributeNS( "http://www.w3.org/1999/xlink",
                    "href", value)
            } else {
                if (value !== false) {
                    // option.selected=false sets it to true :-)
                    try {
                        arg = arg.replace('_', '-')
                        self.setAttributeNS(null, arg, value)
                    } catch (err) {
                        $B.RAISE(_b_.ValueError, "can't set attribute " + arg)
                    }
                }
            }
        }
    }

    dict.tp_new = function(cls, args, kw) {
        var res = $B.DOMNode.$factory(document.createElementNS($svgNS, tagName))
        res[$B.OB_TYPE] = cls
        return res
    }

    dict.$factory = function() {
        var res = $B.DOMNode.$factory(
            document.createElementNS($svgNS, tagName))
        res[$B.OB_TYPE] = dict
        // apply __init__
        dict.tp_init(res, ...arguments)
        return res
    }

    $B.set_func_names(dict, "browser.svg")
    $B.finalize_type(dict)

    return dict
}


// SVG
var $svg_tags = ['a',
'altGlyph',
'altGlyphDef',
'altGlyphItem',
'animate',
'animateColor',
'animateMotion',
'animateTransform',
'circle',
'clipPath',
'color_profile', // instead of color-profile
'cursor',
'defs',
'desc',
'ellipse',
'feBlend',
'foreignObject', //patch to enable foreign objects
'g',
'image',
'line',
'linearGradient',
'marker',
'mask',
'path',
'pattern',
'polygon',
'polyline',
'radialGradient',
'rect',
'set',
'stop',
'svg',
'text',
'tref',
'tspan',
'use']

// create classes
var obj = new Object()
var dicts = {}
for (var i = 0, len = $svg_tags.length; i < len; i++) {
    var tag = $svg_tags[i]
    obj[tag] = makeTagDict(tag)
}

$B.addToImported('_svg', obj)

})(__BRYTHON__)
