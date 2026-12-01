"use strict";
(function($B) {

/*
Formatters for strings and numeric types (int, float, complex)

For strings, support the 3 options:
- printf-style: '%.2f' %8.5
- 'format()' method: "The sum of {} + {} is {}".format(1, 2, 1+2)
- '__format__()' method, called by builtin function format(s, format_spec)

For numeric types, support format(obj, format_spec)
*/

var _b_ = $B.builtins

/*
Specification of the standard format specifier
https://docs.python.org/3/library/string.html#formatspec

format_spec:             [options][width_and_precision][type]
options:                 [[fill]align][sign]["z"]["#"]["0"]
fill:                    <any character>
align:                   "<" | ">" | "=" | "^"
sign:                    "+" | "-" | " "
width_and_precision:     [width_with_grouping][precision_with_grouping]
width_with_grouping:     [width][grouping]
precision_with_grouping: "." [precision][grouping] | "." grouping
width:                   digit+
precision:               digit+
grouping:                "," | "_"
type:                    "b" | "c" | "d" | "e" | "E" | "f" | "F" | "g"
                         | "G" | "n" | "o" | "s" | "x" | "X" | "%"
*/

const digits = '0123456789'
const aligns = '<>=^'
const types = "bcdeEfFgGnosxX%"

// Parser for "standard format specifier" above
function FormatSpec(str, obj, default_type, default_align) {
    this.str = str
    this.obj = obj
    this.pos = 0
    this.type = default_type
    this.align = default_align
}

FormatSpec.prototype.parse = function() {
    this.parse_options()
    this.parse_width_and_precision()
    this.parse_type()

    if (this.pos !== this.str.length) {
        $B.RAISE(_b_.ValueError,
            `Invalid format specifier '${this.str}' ` +
            `for object of type '${$B.class_name(this.obj)}'`
        )
    }
    this.validate()
}

FormatSpec.prototype.parse_options = function() {
    this.parse_fill_align()
    this.parse_sign()
    this.parse_z()
    this.parse_alternate()
    this.parse_zero()
}

FormatSpec.prototype.parse_fill_align = function() {
    let fill = this.str[this.pos]
    let align = this.str[this.pos + 1]
    if (aligns.includes(align)) {
        this.fill = fill
        this.align = align
        this.pos += 2
    } else if (aligns.includes(this.str[this.pos])) {
        this.fill = ' '
        this.align = this.str[this.pos]
        this.pos++
    }
}

FormatSpec.prototype.parse_sign = function() {
    let char = this.str[this.pos]
    if ('-+ '.includes(char)) {
        this.sign = char
        this.pos++
    }
}

FormatSpec.prototype.parse_z = function() {
    let char = this.str[this.pos]
    if (char == 'z') {
        this.z = true
        this.pos++
    }
}

FormatSpec.prototype.parse_alternate = function() {
    let char = this.str[this.pos]
    if (char == '#') {
        this.alternate = true
        this.pos++
    }
}

FormatSpec.prototype.parse_zero = function() {
    let char = this.str[this.pos]
    if (char == '0') {
        this.fill = '0'
        this.align = this.align ?? '='
        this.pos++
    }
}

FormatSpec.prototype.parse_width_and_precision = function() {
    this.parse_width_with_grouping()
    this.parse_precision_with_grouping()
}

FormatSpec.prototype.parse_width_with_grouping = function() {
    let pos = this.pos
    while (this.pos < this.str.length &&
            digits.includes(this.str[this.pos])) {
        this.pos++
    }
    if (this.pos > pos) {
        this.width = this.str.substring(pos, this.pos)
    }
    pos = this.pos
    let grouping = this.str[this.pos]
    if (',_'.includes(grouping)) {
        this.grouping = grouping
        this.pos++
    }
    if (this.grouping) {
        let next_grouping = this.str[this.pos]
        if (',_'.includes(next_grouping)) {
            if (next_grouping != this.grouping) {
                $B.RAISE(_b_.ValueError, `cannot specify both ',' and '_'`)
            }
        }
    }
}

FormatSpec.prototype.parse_precision_with_grouping = function() {
    if (this.str[this.pos] != '.') {
        return
    }
    this.pos++
    let pos = this.pos
    let consumed = 0
    while (this.pos < this.str.length &&
            digits.includes(this.str[this.pos])) {
        this.pos++
        consumed++
    }
    if (consumed) {
        this.precision = parseInt(this.str.substring(pos, this.pos))
    }
    let grouping = this.str[this.pos]
    if (',_'.includes(grouping)) {
        this.decimal_grouping = grouping
        consumed++
        this.pos++
    }
    if (consumed == 0) {
        $B.RAISE(_b_.ValueError, "Format specifier missing precision")
    }

    if (this.decimal_grouping) {
        let next_grouping = this.str[this.pos]
        if (',_'.includes(next_grouping)) {
            if (next_grouping != this.decimal_grouping) {
                $B.RAISE(_b_.ValueError, `cannot specify both ',' and '_'`)
            }
        }
    }
}

FormatSpec.prototype.parse_type = function() {
    let type = this.str[this.pos]
    if (types.includes(type)) {
        this.type = type
        this.pos++
    }
}

FormatSpec.prototype.validate = function() {
    // Check format validity for the specified type
    let type = this.type
    if (type) {
        for (let grouping of [this.grouping, this.decimal_grouping]) {
            if (grouping == ',') {
                if (! 'deEfFgG%'.includes(type)) {
                    $B.RAISE(_b_.ValueError,
                        `Cannot specify '${grouping}' with '${type}'.`
                    )
                }
            } else if (grouping == '_') {
                if (! 'deEfFgG%boxX'.includes(type)) {
                    $B.RAISE(_b_.ValueError,
                        `Cannot specify '${grouping}' with '${type}'.`
                    )
                }
            }
        }
        if (this.sign && type == 's') {
            $B.RAISE(_b_.ValueError,
                'Sign not allowed in string format specifier'
            )
        }
    }
}

$B.parse_format_spec = function(spec, obj) {
    let format_spec = new FormatSpec(spec, obj)
    format_spec.parse()
    return format_spec
}

// Apply width, fill and align options
// Returns an objet with attributes 'string' (the formatted result) and
// 'fill_left', the number of fills added left, used for float formatting
function format_width(s, fmt) {
    if (fmt.width === undefined) {
        return {string: s}
    }
    if (s.length >= fmt.width) {
        return {string: s}
    }
    let fill = fmt.fill || " ",
        align = fmt.align || "<",
        missing = fmt.width - s.length,
        fill_left = 0,
        fill_right = 0
    switch (align) {
        case "<":
            fill_right = missing
            break
        case ">":
            fill_left = missing
            break
        case "=":
            // the padding goes after the sign and the prefix of the base
            var lead = s.match(fmt.alternate ? /^[+\- ]?(0[xXoObB])?/ :
                /^[+\- ]?/)[0]
            return {
                string: lead + fill.repeat(missing) + s.substr(lead.length)
            }
        case "^":
            var left = parseInt(missing / 2)
            fill_left = left
            fill_right = missing - left
            break
    }
    let string = fill.repeat(fill_left) + s + fill.repeat(fill_right)
    return {
        string,
        fill_left
    }
}

var format_sign = function(val, flags) {
    switch (flags.sign) {
        case '+':
            // indicates that a sign should be used for both positive as well
            // as negative numbers
            return (val >= 0 || isNaN(val)) ? '+' : ''
        case '-':
            // indicates that a sign should be used only for negative numbers
            // (this is the default behavior)
            return ''
        case ' ':
            // indicates that a leading space should be used on positive
            // numbers, and a minus sign on negative numbers
            return (val >= 0 || isNaN(val)) ? ' ' : ''
    }

    if (flags.space) {
        if (val >= 0) {
            return " "
        }
    }

    return ''
}

function round_half(value) {
    let floor = Math.floor(value)
    let ceil = Math.ceil(value)
    if (floor == ceil) {
        return value
    }
    let decimal = value - floor
    if (decimal != 0 && decimal == ceil - value) {
        // exact halves
        let s = floor.toFixed(0)
        if ('02468'.includes(s[s.length - 1])) {
            return floor
        } else {
            return ceil
        }
    }
    return value
}

function to_decimal(number, precision) {
    /*
    Return the string represention of the number with the specified
    precision.
    The number is returned with digits, not as exponential.
    Used for format specifier with type 'f'
    */
    let neg = number < 0
    if (neg) {
        number = -number
    }
    let bin = number.toString(2)
    let [int, fract] = bin.split('.')
    int = BigInt('0b' + int)
    if (precision == 0 && fract && fract[0] == 1) {
        // If the fractional part of the binary representation starts with 1,
        // it means that the number is just between int and int + 1 if fract
        // is just 1, or closer to int + 1 if fract has more than 1 bit
        if (fract.length > 1) {
            // closer to int + 1 : round to int + 1
            int += 1n
        } else {
            // exactly between int and int + 1 : round to even
            if (int % 2n == 1) {
                int += 1n
            }
        }
    }
    let res = int + ''
    if (precision > 0 && fract !== undefined) {
        let pow = 10n ** BigInt(precision)
        let denom = 2n ** BigInt(fract.length)
        let fract10 = BigInt('0b' + fract) * pow
        let quot = fract10 / denom
        let rest = fract10 - quot * denom
        if (2n * rest > denom) {
            quot += 1n
        } else if (2n * rest == denom) {
            // round to even
            if (quot % 2n == 1) {
                quot += 1n
            }
        }
        if (quot) {
            let quot_length = (quot + '').length
            if (quot_length < precision) {
                quot = '0'.repeat(precision - quot_length) + quot
                quot_length = quot.length
            }
            res += '.' + quot
        } else {
            if (precision) {
                res += '.' + '0'.repeat(precision)
            }
        }
    } else if (precision > 0) {
        res += '.' + '0'.repeat(precision)
    }
    if (neg) {
        res = '-' + res
    }
    return res
}

function preformat(self, fmt) {
    var value = self.value

    if (fmt.type == "e" || fmt.type == "E") {
        let res
        if (fmt.precision == 0 && Math.abs(value) >= 1) {
            value = round_half(value)
        }

        res = value.toExponential(fmt.precision)

        if (res.includes('e')) {
            let exp = parseInt(res.substr(res.search("e") + 1))
            if (Math.abs(exp) < 10) {
                res = res.substr(0, res.length - 1) + "0" +
                    res.charAt(res.length - 1)
            }
        } else {
            res += 'e+00'
        }
        let [i, f] = res.split('e')
        if (fmt.alternate && ! i.includes('.')) {
            i += '.'
            res = [i, f].join('e')
        }
        res = fmt.type == "E" ? res.toUpperCase() : res
        res = fmt.sign == '+' && value !== 0 ? '+' + res : res
        return res
    }

    if ('fF'.includes(fmt.type)) {
        if (value == 0) {
            return '0.' + '0'.repeat(fmt.precision)
        }
        let res = to_decimal(value, fmt.precision)
        if (fmt.alternate && ! res.includes('.')) {
            res += '.'
        }
        if (fmt.sign && fmt.sign != '-' && ! res[0].startsWith('-')) {
            res = fmt.sign + res
        }
        return res
    }

    var res
    if (fmt.precision !== undefined) {
        let prec = fmt.precision
        if (prec == 0) {
            if (Math.abs(value) > 1) {
                value = round_half(value)
            }
            if ('fF'.includes(fmt.type)) {
                let res = $B.roundDownToFixed(value, 0)
                if (fmt.alternate && ! res.endsWith('.')) {
                    res += '.'
                }
                return res
            }
        }
        // apply float_round to a fake float with correct value
        res = $B.float_round({value}, prec).value + ''
        //res = to_decimal(value, prec)

        if (value < 0 && ! res.startsWith('-')) {
            // might happen eg if -0.001 is rounded to 0
            res = '-' + res
        }

        let pt_pos = res.indexOf(".")
        if(fmt.type !== undefined &&
                (fmt.type == "%" || fmt.type.toLowerCase() == "f")){
            if (pt_pos == -1) {
                if (fmt.alternate || fmt.precision > 0) {
                    res += '.'
                }
                res += "0".repeat(fmt.precision)
            } else {
                var missing = fmt.precision - res.length + pt_pos + 1
                if (missing > 0) {
                    res += "0".repeat(missing)
                }
            }
        } else if (fmt.type && fmt.type.toLowerCase() == "g") {
            let exp_fmt = preformat(self, {type: "e"}).split("e"),
                exp = parseInt(exp_fmt[1])
            let precision = fmt.precision
            if (precision == 0) {
                precision = 1
            }
            if (-4 <= exp && exp < precision) {
                res = preformat(self,
                        {type: "f", precision: precision - 1 - exp})
            } else {
                res = preformat(self,
                    {type: "e", precision: precision - 1})
            }
            let parts = res.split("e")
            if (fmt.alternate) {
                if (parts[0].search(/\./) == -1) {
                    parts[0] += '.'
                }
            } else {
                let signif = parts[0]
                if (signif.indexOf('.') > 0) {
                    while (signif.endsWith("0")) {
                        signif = signif.substr(0, signif.length - 1)
                    }
                }
                if (signif.endsWith(".")) {
                    signif = signif.substr(0, signif.length - 1)
                }
                parts[0] = signif
            }
            res = parts.join("e")
            if (fmt.type == "G") {
                res = res.toUpperCase()
            }
            return res
        } else if (fmt.type === undefined) {
            /*
            For float this is like 'g', except that when fixed-point notation
            is used to format the result, it always includes at least one
            digit past the decimal point, and that scientific notation is used
            from an exponent of the precision minus one.
            */
            let precision = Math.max(prec, 1),
                exp = parseInt(value.toExponential(precision - 1).split('e')[1])
            if (exp < -4 || exp >= precision - 1) {
                let [mantissa, exponent] = preformat(self,
                    {type: 'e', precision: precision - 1}).split('e')
                if (! fmt.alternate && mantissa.includes('.')) {
                    mantissa = mantissa.replace(/\.?0+$/, '')
                }
                res = mantissa + 'e' + exponent
            } else {
                res = preformat(self, {type: 'f', precision: precision - 1 - exp})
            }
        } else {
            let res1 = value.toExponential(fmt.precision - 1),
                exp = parseInt(res1.substr(res1.search("e") + 1))
            if (exp < -4 || exp >= fmt.precision - 1) {
                var elts = res1.split("e")
                // Remove trailing 0 from mantissa
                while (elts[0].endsWith("0")) {
                    elts[0] = elts[0].substr(0, elts[0].length - 1)
                }
                res = elts.join("e")
            }
        }
    } else {
        res = _b_.str.$factory(self)
    }

    if ((fmt.type === undefined && ! fmt.alternate) ||
            "gGn".indexOf(fmt.type) != -1) {
        // remove trailing 0 for non-exponential formats
        if (res.search("e") == -1) {
            while (res.charAt(res.length - 1) == "0") {
                res = res.substr(0, res.length - 1)
            }
        }
        if (res.charAt(res.length - 1) == ".") {
            if (fmt.type === undefined) {
                res += "0"
            } else {
                res = res.substr(0, res.length - 1)
            }
        }
    }

    if (fmt.sign !== undefined) {
        if ((fmt.sign == " " || fmt.sign == "+" ) && value > 0) {
            res = fmt.sign + res
        }
    }

    if (fmt.type == "%") {
        res += "%"
    }

    return res
}

// String formatting
$B.printf_format = function(s, type, args) {
    // printf-style bytes or string formatting
    // s is a string
    // type is 'str' or 'bytes', the class of the original formatted object
    // args are the arguments passed to %
    var argpos = null,
        getitem
    if ($B.is_tuple(args)) {
        argpos = 0
    } else {
        getitem = $B.$getattr(args, "__getitem__", _b_.None)
    }
    var ret = '', // return value
        nbph = 0, // number of placeholders
        pos = 0,  // position in s
        len = s.length
    while (pos < len) {
        var fmtpos = s.indexOf("%", pos)
        if (fmtpos < 0) {
            ret += s.substring(pos)
            break
        }
        ret += s.substring(pos, fmtpos)
        pos = fmtpos
        if (s[pos + 1] == '%') {
            ret += '%'
            pos += 2
        } else {
            nbph++
            if (nbph > 1) {
                // issue 2184
                if((! $B.is_tuple(args)) &&
                        ! is_mapping(args)){
                    $B.RAISE(_b_.TypeError,
                        "not enough arguments for format string")
                }
            }
            var fmt = parse_mod_format(s, type, pos)
            pos = fmt.end + 1
            if (fmt.padding == '*') {
                // read value in arguments
                if (args[argpos] === undefined) {
                    $B.RAISE(_b_.ValueError, 'no value for field width *')
                }
                fmt.padding = args[argpos]
                argpos++
            }
            if (fmt.precision == '*') {
                // read value in arguments
                if (args[argpos] === undefined) {
                    $B.RAISE(_b_.ValueError, 'no value for precision *')
                }
                fmt.precision = args[argpos]
                argpos++
            }
            var func = char_mapping[fmt.conversion_type],
                value
            if (fmt.mapping_key !== undefined) {
                value = $B.$call(getitem, fmt.mapping_key)
            } else {
                if (argpos === null) {
                    value = args
                } else {
                    value = args[argpos]
                    if (value === undefined) {
                        $B.RAISE(_b_.TypeError,
                            "not enough arguments for format string")
                    }
                    argpos++
                }
            }
            ret += func(value, fmt, type)
        }
    }

    if (argpos !== null) {
        if (args.length > argpos) {
            $B.RAISE(_b_.TypeError,
                "not all arguments converted during string formatting")
        } else if (args.length < argpos) {
            $B.RAISE(_b_.TypeError,
                "not enough arguments for format string")
        }
    } else if (nbph == 0 && ($B.is_str(args) ||
            $B.$getattr(args, '__getitem__', $B.NULL) === $B.NULL)) {
        // PyMapping_Check: any subscriptable object except str is a
        // "mapping" here, eg a list
        $B.RAISE(_b_.TypeError,
            "not all arguments converted during string formatting")
    }
    return ret
}
var signed_hex_format = function(val, upper, flags) {
    var ret
    if (! $B.is_int(val)) {
        $B.RAISE(_b_.TypeError,
            `%X format: an integer is required, not ${$B.class_name(val)}`)
    } else if ($B.$isinstance(val, _b_.bool)) {
        val = val ? 1 : 0
    }

    ret = $B.int_value(val).toString(16)
    ret = format_int_precision(ret, flags)
    if (upper) {ret = ret.toUpperCase()}
    if (flags.pad_char === "0") {
        if (val < 0) {
            ret = ret.substring(1)
            ret = "-" + format_padding(ret, flags, true)
        }
        var sign = format_sign(val, flags)
        if (sign !== "") {
            ret = sign + format_padding(ret, flags, true)
        }
    }

    if (flags.alternate) {
        if (ret.charAt(0) === "-") {
            if (upper) {ret = "-0X" + ret.slice(1)} else {ret = "-0x" + ret.slice(1)}
        } else {
            if (upper) {ret = "0X" + ret} else {ret = "0x" + ret}
        }
    }
    return format_padding(format_sign(val, flags) + ret, flags)
}

var octal_format = function(val, flags) {
    number_check(val, flags)
    var ret

    ret = $B.int_value(val).toString(8)

    ret = format_int_precision(ret, flags)

    if (flags.pad_char === "0") {
        if (val < 0) {
            ret = ret.substring(1)
            ret = "-" + format_padding(ret, flags, true)
        }
        var sign = format_sign(val, flags)
        if (sign !== "") {
            ret = sign + format_padding(ret, flags, true)
        }
    }

    if (flags.alternate) {
        if (ret.charAt(0) === "-") {ret = "-0o" + ret.slice(1)} else {ret = "0o" + ret}
    }
    return format_padding(ret, flags)
}

function series_of_bytes(val, flags) {
    if ($B.get_class(val).$buffer_protocol) {
        var it = _b_.iter(val),
            ints = []
        while (true) {
            try {
                ints.push(_b_.next(it))
            } catch (err) {
                if ($B.is_exc(err, _b_.StopIteration)) {
                    var b = _b_.bytes.$factory(ints)
                    return format_padding($B.bytes_decode(b, "ascii"), flags)
                }
                throw err
            }
        }
    } else {
        try {
            var bytes_obj = $B.$getattr(val, "__bytes__")()
            return format_padding($B.bytes_decode(bytes_obj), flags)
        } catch (err) {
            if ($B.is_exc(err, _b_.AttributeError)) {
                $B.RAISE(_b_.TypeError, "%b does not accept '" +
                    $B.class_name(val) + "'")
            }
            throw err
        }
    }
}

var single_char_format = function(val, flags, type) {
    if (type == 'bytes') {
        if ($B.is_int(val)) {
            if ($B.is_big_int(val) || val < 0 || val > 255) {
                $B.RAISE(_b_.OverflowError, "%c arg not in range(256)")
            }
        } else if ($B.$isinstance(val, [_b_.bytes, _b_.bytearray])) {
            if (val.source.length > 1) {
                $B.RAISE(_b_.TypeError,
                    "%c requires an integer in range(256) or a single byte")
            }
            val = val.source[0]
        }
    } else {
        if ($B.is_str(val)) {
            if (_b_.str.mp_length(val) == 1) {
                return val
            }
            $B.RAISE(_b_.TypeError, "%c requires int or char")
        } else if (! $B.is_int(val)) {
            $B.RAISE(_b_.TypeError, "%c requires int or char")
        }
        if ($B.is_big_int(val)) {
            val = $B.int_value(val)
            if((val < 0 || val >= 0x110000) ||
                    (val < 0 || val >= 0x110000)){
                $B.RAISE(_b_.OverflowError, '%c arg not in range(0x110000)')
            }
        }
    }
    return format_padding(_b_.chr(val), flags)
}

var num_flag = function(c, flags) {
    if (c === "0" && ! flags.padding && ! flags.decimal_point && ! flags.left) {
        flags.pad_char = "0"
        return
    }
    if (!flags.decimal_point) {
        flags.padding = (flags.padding || "") + c
    } else {
        flags.precision = (flags.precision || "") + c
    }
}

// exception thrown when an unsupported char is encountered in legacy format
var UnsupportedChar = function() {
    this.name = "UnsupportedChar"
}

var decimal_point_flag = function(val, flags) {
    if (flags.decimal_point) {
        // can only have one decimal point
        throw new UnsupportedChar()
    }
    flags.decimal_point = true
}

var neg_flag = function(val, flags) {
    flags.pad_char = " "  // overrides '0' flag
    flags.left = true
}

var space_flag = function(val, flags) {
    flags.space = true
}

var sign_flag = function(val, flags) {
    flags.sign = true
}

var alternate_flag = function(val, flags) {
    flags.alternate = true
}


var number_check = function(s, flags) {
    if (! $B.$isinstance(s, [_b_.int, _b_.float])) {
        var type = flags.conversion_type
        $B.RAISE(_b_.TypeError, `%${type} format: a real number ` +
            `is required, not ${$B.class_name(s)}`)
    }
}

var get_char_array = function(size, char) {
    if (size <= 0) {
        return ""
    }
    return new Array(size + 1).join(char)
}

var format_padding = function(s, flags, minus_one) {
    var padding = flags.padding
    if (! padding) {  // undefined
        return s
    }
    s = s.toString()
    padding = parseInt(padding, 10)
    if (minus_one) {  // numeric formatting where sign goes in front of padding
        padding -= 1
    }
    if (! flags.left) {
        return get_char_array(padding - s.length, flags.pad_char) + s
    } else {
        // left adjusted
        return s + get_char_array(padding - s.length, flags.pad_char)
    }
}

const max_precision = 2 ** 31 - 4,
      max_repeat = 2 ** 30 - 1

var format_int_precision = function(val, flags) {
    var precision = flags.precision
    if (! precision) {
        return _b_.str.$factory(val)
    }
    precision = parseInt(precision, 10)
    if (precision > max_precision) {
        $B.RAISE(_b_.OverflowError, 'precision too large')
    }
    var s
    if ($B.is_big_int(val)) {
       s = $B.int_value(val).toString()
    } else {
       s = val.toString()
    }
    if (precision - s.length > max_repeat) {
        $B.RAISE(_b_.OverflowError, 'precision too large')
    }
    if (s[0] === "-") {
        return "-" + "0".repeat(Math.max(0, precision - s.length + 1)) +
            s.slice(1)
    }
    return "0".repeat(Math.max(0, precision - s.length)) + s
}

var format_float_precision = function(val, upper, flags, modifier) {
    var precision = flags.precision
    if (isFinite(val)) {
        return modifier(val, precision, flags, upper)
    }
    if (val === Infinity) {
        val = "inf"
    } else if (val === -Infinity) {
        val = "-inf"
    } else {
        val = "nan"
    }
    if (upper) {
        return val.toUpperCase()
    }
    return val
}

var format_sign = function(val, flags) {
    if (flags.sign) {
        if (val >= 0 || isNaN(val) || val === Number.POSITIVE_INFINITY) {
            return "+"
        }
    } else if (flags.space) {
        if (val >= 0 || isNaN(val)) {
            return " "
        }
    }
    return ''
}

var str_format = function(val, flags) {
    // string format supports left and right padding
    flags.pad_char = " "  // even if 0 padding is defined, don't use it
    return format_padding(_b_.str.$factory(val), flags)
}

var num_format = function(val, flags) {
    number_check(val, flags)
    if ($B.$isinstance(val, _b_.float)) {
        val = parseInt(val.value)
    } else if (! $B.is_int(val)) {
        val = parseInt(val)
    } else if ($B.$isinstance(val, _b_.bool)) {
        val = val ? 1 : 0
    }

    var s = format_int_precision(val, flags)
    if (flags.pad_char === "0") {
        if (val < 0) {
            s = s.substring(1)
            return "-" + format_padding(s, flags, true)
        }
        var sign = format_sign(val, flags)
        if (sign !== "") {
            return sign + format_padding(s, flags, true)
        }
    }

    return format_padding(format_sign(val, flags) + s, flags)
}

var repr_format = function(val, flags) {
    flags.pad_char = " "  // even if 0 padding is defined, don't use it
    return format_padding(_b_.repr(val), flags)
}

var ascii_format = function(val, flags, type) {
    flags.pad_char = " "  // even if 0 padding is defined, don't use it
    var ascii
    if (type == 'bytes') {
        var repr = _b_.repr(val)
        ascii = _b_.str.tp_funcs.encode(repr, 'ascii', 'backslashreplace')
        ascii = $B.bytes_decode(ascii, 'ascii')
    } else {
        ascii = _b_.ascii(val)
    }
    return format_padding(ascii, flags)
}

// converts val to Javascript number and sets precision if missing
var _float_helper = function(val, flags) {
    number_check(val, flags)
    if (flags.precision === undefined) {
        if (! flags.decimal_point) {
            flags.precision = 6
        } else {
            flags.precision = 0
        }
    } else {
        flags.precision = parseInt(flags.precision, 10)
        validate_precision(flags.precision)
    }
    return $B.is_int(val) ? val : val.value
}

var validate_precision = function(precision) {
    // force precision to limits of javascript
    if (precision > 20) {
        precision = 20
    }
}

function handle_special_values(value, upper) {
    var special
    if (isNaN(value)) {
        special = upper ? "NAN" : "nan"
    } else if (value == Number.POSITIVE_INFINITY) {
        special = upper ? "INF" : "inf"
    } else if (value == Number.NEGATIVE_INFINITY) {
        special = upper ? "-INF" : "-inf"
    }
    return special
}

// gG
var floating_point_format = function(value, upper, flags) {
    var val = _float_helper(value, flags)
    var special = handle_special_values(val, upper)
    if (special) {
        return format_padding(format_sign(val, flags) + special, flags)
    }
    var p = flags.precision
    if (p == 0) {
        p = 1
    }
    var exp_format = val.toExponential(p - 1),
        e_index = exp_format.indexOf('e'),
        exp = parseInt(exp_format.substr(e_index + 1)),
        res

    function remove_zeros(v) {
        if (flags.alternate) {
            return v
        }
        if (v.indexOf('.') > -1) {
            while (v.endsWith('0')) {
                v = v.substr(0, v.length - 1)
            }
            if (v.endsWith('.')) {
                v = v.substr(0, v.length - 1)
            }
        }
        return v
    }

    if (-4 <= exp && exp < p) {
        /*
        If m <= exp < p, where m is -4 for floats and -6 for Decimals, the
        number is formatted with presentation type 'f' and precision p-1-exp
        */
        flags.precision = Math.max(0, p - 1 - exp)
        res = floating_point_decimal_format(value, upper, flags)
        res = remove_zeros(res)
    } else {
        /*
        Otherwise, the number is formatted with presentation type 'e' and
        precision p-1
        */
        flags.precision = Math.max(0, p - 1)
        var delim = upper ? 'E' : 'e',
            exp_fmt = floating_point_exponential_format(value, upper, flags),
            parts = exp_fmt.split(delim)
        parts[0] = remove_zeros(parts[0])
        res = parts.join(delim)
    }
    return format_padding(format_sign(val, flags) + res, flags)
}

var roundDownToFixed = $B.roundDownToFixed = function(v, d) {
    if (d == 0 && v.toString().indexOf('e') > -1) {
        // with precision 0, never include "e"
        return BigInt(v).toString()
    }
    const mul = Math.pow(10, d)
    var is_neg = v < 0
    if (is_neg) {
        v = -v
    }
    var res_floor = (Math.floor(v * mul) / mul).toFixed(d),
        res_ceil = (Math.ceil(v * mul) / mul).toFixed(d),
        res
    if (v - res_floor == res_ceil - v) {
        // if two multiples are equally close, rounding is done toward
        // the even choice
        var last = res_floor[res_floor.length - 1]
        res = last.match(/[02468]/) ? res_floor : res_ceil
    } else {
        res = v - res_floor < res_ceil - v ? res_floor : res_ceil
    }
    return is_neg ? '-' + res : res
}

// fF
var floating_point_decimal_format = function(val, upper, flags) {
    val = _float_helper(val, flags)
    var unpadded = format_float_precision(val, upper, flags,
        function(val, precision, flags) {
            let res = to_decimal(val, precision)
            //var res = roundDownToFixed(val, precision)
            if (precision === 0 && flags.alternate) {
                res += '.'
            }
            if (Object.is(val, -0)) {
                res = '-' + res
            }
            return res
        })
    return format_padding(format_sign(val, flags) + unpadded,
        flags)
}

var _floating_exp_helper = function(val, precision, flags, upper) {
    var is_neg = false,
        val_pos = val.toString()
    if (val < 0) {
        is_neg = true
        val_pos = val_pos.substr(1)
    } else if (Object.is(val, -0)) {
        is_neg = true
    }

    var parts = val_pos.split('.'),
        exp = 0,
        exp_sign = '+',
        mant
    if (parts[0] == '0') {
        if (parts[1]) {
            exp_sign = '-'
            exp++
            var i = 0
            while (parts[1][i] == '0') {
                i++
            }
            exp += i
            mant = parts[1][i]
            if (parts[1][i + 1]) {
                mant += '.' + parts[1].substr(i + 1)
            }
        } else {
            mant = '0'
        }
    } else {
        exp = parts[0].length - 1
        mant = parts[0][0]
        if (parts[0].length > 1) {
            mant += '.' + parts[0].substr(1) + (parts[1] || '')
        } else if (parts[1]) {
            mant += '.' + parts[1]
        }
    }
    mant = parseFloat(mant)
    // round mantissa to precision
    mant = roundDownToFixed(parseFloat(mant), precision)
    if (parseFloat(mant) == 10) {
        // 9.5 is rounded to 10 !
        parts = mant.split('.')
        parts[0] = '1'
        mant = parts.join('.')
        exp = parseInt(exp) + (exp_sign == '+' ? 1 : -1)
        if (exp == 0) {
            exp_sign = '+'
        }
    }
    if (flags.alternate && mant.indexOf('.') == -1) {
        mant += '.'
    }

    if (exp.toString().length == 1) {
        // exponent has at least 2 digits
        exp = '0' + exp
    }
    return `${is_neg ? '-' : ''}${mant}${upper ? 'E' : 'e'}${exp_sign}${exp}`
}

// eE
var floating_point_exponential_format = function(value, upper, flags) {
    var val = _float_helper(value, flags)
    return format_padding(format_sign(val, flags) +
        format_float_precision(val, upper, flags, _floating_exp_helper), flags)
}

function is_mapping(obj) {
    return _b_.hasattr(obj, 'keys') && _b_.hasattr(obj, '__getitem__')
}


const conversion_flags = '#0- +',
      length_modifiers = 'hlL',
      conversion_types = 'diouxXeEfFgGcrsa'

function parse_mod_format(s, type, pos) {
    var flags = {pad_char: ' '},
        len = s.length,
        start_pos = pos,
        mo
    pos++
    while (pos < len) {
        var char = s[pos]
        if (char == '(') {
            var end = s.substr(pos).indexOf(')')
            if (end == -1) {
                $B.RAISE(_b_.ValueError, 'incomplete format key')
            } else {
                flags.mapping_key = s.substr(pos + 1, end - 1)
                pos += end + 1
            }
        } else if (conversion_flags.indexOf(char) > -1) {
            flags.conversion_flag = char
            if (char == '#') {
                flags.alternate = true
            } else if (char == '-') {
                flags.left = true
            } else if (char == '+') {
                flags.sign = '+'
            } else if (char == '0') {
                flags.pad_char = '0'
            } else if (char == ' ') {
                flags.space = true
            }
            pos++
        } else if (char == '*') {
            flags.padding = '*'
            pos++
        } else if (mo = /^\d+/.exec(s.substr(pos))) {
            flags.padding = mo[0]
            pos += mo[0].length
        } else if (char == '.') {
            pos++
            if (s[pos] == '*') {
                flags.precision = '*'
                pos++
            } else if (mo = /^\d+/.exec(s.substr(pos))) {
                flags.precision = mo[0]
                pos += mo[0].length
            } else {
                flags.precision = "0"
            }
        } else if (length_modifiers.indexOf(char) > -1) {
            flags.length_modifier = char
            pos++
        }else if((conversion_types.indexOf(char) > -1) ||
                (char == 'b' && type == 'bytes')){
            if (type == 'bytes') {
                if (char == 's') {
                    // for bytes, 's' is an alias for 'b'
                    char = 'b'
                } else if (char == 'r') {
                    char = 'a'
                }
            }
            flags.conversion_type = char
            flags.end = pos
            flags.string = s.substring(start_pos, pos + 1)
            if (flags.left && flags.pad_char == '0') {
                // conversion flag "-" overrides "0" if both are given
                flags.pad_char = ' '
            }
            return flags
        } else {
            $B.RAISE(_b_.ValueError, `invalid character in format: ${char}`)
        }
    }
    $B.RAISE(_b_.ValueError, 'invalid format')
}

var char_mapping = {
    "b": series_of_bytes,
    "s": str_format,
    "d": num_format,
    "i": num_format,
    "u": num_format,
    "o": octal_format,
    "r": repr_format,
    "a": ascii_format,
    "g": function(val, flags) {
        return floating_point_format(val, false, flags)
    },
    "G": function(val, flags) {
        return floating_point_format(val, true, flags)
    },
    "f": function(val, flags) {
        return floating_point_decimal_format(val, false, flags)
    },
    "F": function(val, flags) {
        return floating_point_decimal_format(val, true, flags)
    },
    "e": function(val, flags) {
        return floating_point_exponential_format(val, false, flags)
    },
    "E": function(val, flags) {
        return floating_point_exponential_format(val, true, flags)
    },
    "x": function(val, flags) {return signed_hex_format(val, false, flags)},
    "X": function(val, flags) {return signed_hex_format(val, true, flags)},
    "c": single_char_format,
    "0": function(val, flags) {return num_flag("0", flags)},
    "1": function(val, flags) {return num_flag("1", flags)},
    "2": function(val, flags) {return num_flag("2", flags)},
    "3": function(val, flags) {return num_flag("3", flags)},
    "4": function(val, flags) {return num_flag("4", flags)},
    "5": function(val, flags) {return num_flag("5", flags)},
    "6": function(val, flags) {return num_flag("6", flags)},
    "7": function(val, flags) {return num_flag("7", flags)},
    "8": function(val, flags) {return num_flag("8", flags)},
    "9": function(val, flags) {return num_flag("9", flags)},
    "-": neg_flag,
    " ": space_flag,
    "+": sign_flag,
    ".": decimal_point_flag,
    "#": alternate_flag
}

$B.format_type = char_mapping

// Code for str.format()

$B.parse_format = function(fmt_string) {
    // Parse a "format string", as described in the Python documentation
    // Return a format object. For the format string
    //     a.x[z]!r:...
    // the object has attributes :
    // - name : "a"
    // - name_ext : [".x", "[z]"]
    // - conv : r
    // - spec : rest of string after :

    var elts = fmt_string.split(":"),
        name,
        conv,
        spec,
        name_ext = []
    if (elts.length == 1) {
        // No : in the string : it only contains a name
        name = fmt_string
    } else {
        // name is before the first ":"
        // spec (the format specification) is after
        name = elts[0]
        spec = elts.splice(1).join(":")
    }

    elts = name.split("!")
    if (elts.length > 1) {
        name = elts[0]
        conv = elts[1] // conversion flag
    }

    if (name !== undefined) {
        // "name' may be a subscription or attribute
        // Put these "extensions" in the list "name_ext"
        function name_repl(match) {
            name_ext.push(match)
            return ""
        }
        var name_ext_re = /\.[_a-zA-Z][_a-zA-Z0-9]*|\[[_a-zA-Z][_a-zA-Z0-9]*\]|\[[0-9]+\]/g
        name = name.replace(name_ext_re, name_repl)
    }

    return {name: name, name_ext: name_ext,
        conv: conv, spec: spec || "", string: fmt_string}
}

$B.split_format = function(s) {
    // Parse self to detect formatting instructions
    // Create a list "parts" made of sections of the string :
    // - elements of even rank are literal text
    // - elements of odd rank are "format objects", built from the
    //   format strings in self (of the form {...})
    var pos = 0,
        _len = s.length,
        car,
        text = "",
        parts = [],
        rank = 0
    while (pos < _len) {
        car = s.charAt(pos)
        if (car == "{" && s.charAt(pos + 1) == "{") {
            // replace {{ by literal {
            text += "{"
            pos += 2
        } else if (car == "}" && s.charAt(pos + 1) == "}") {
            // replace }} by literal }
            text += "}"
            pos += 2
        } else if (car == "{") {
            // Start of a format string

            // Store current literal text
            parts.push(text)

            // Search the end of the format string, ie the } closing the
            // opening {. Since the string can contain other pairs {} for
            // nested formatting, an integer nb is incremented for each { and
            // decremented for each } ; the end of the format string is
            // reached when nb == 0
            var end = pos + 1,
                nb = 1
            while (end < _len) {
                if (s.charAt(end) == "{") {nb++; end++} else if (s.charAt(end) == "}") {
                    nb--; end++
                    if (nb == 0) {
                        // End of format string
                        var fmt_string = s.substring(pos + 1, end - 1)

                        // Create a format object, by function parse_format
                        var fmt_obj = $B.parse_format(fmt_string)
                        fmt_obj.raw_name = fmt_obj.name
                        fmt_obj.raw_spec = fmt_obj.spec

                        // If no name is explicitely provided, use the rank
                        if (!fmt_obj.name) {
                            fmt_obj.name = rank + ""
                            rank++
                        }

                        if (fmt_obj.spec !== undefined) {
                            // "spec" may contain "nested replacement fields"
                            // Replace empty fields by the rank in positional
                            // arguments
                            function replace_nested(name, key) {
                                if (key == "") {
                                    // Use implicit rank
                                    return "{" + rank++ + "}"
                                }
                                return "{" + key + "}"
                            }
                            fmt_obj.spec = fmt_obj.spec.replace(/\{(.*?)\}/g,
                                replace_nested)
                        }

                        // Store format object in list "parts"
                        parts.push(fmt_obj)
                        text = ""
                        break
                    }
                } else {end++}
            }
            if (nb > 0) {
                $B.RAISE(_b_.ValueError, "wrong format " + s)
            }
            pos = end
        } else {
            text += car
            pos++
        }
    }
    if (text) {
        parts.push(text)
    }
    return parts
}

// code for str.format()
$B.str_format = function(_self, getitem, args, kw) {
    var parts = $B.split_format(_self)

    // Apply formatting to the values passed to format()
    var res = "",
        fmt

    for (let i = 0; i < parts.length; i++) {
        // Literal text is added unchanged
        if (typeof parts[i] == "string") {
            res += parts[i]
            continue
        }

        // Format objects
        fmt = parts[i]

        if (fmt.spec !== undefined) {
            // "spec" may contain "nested replacement fields"
            // In this case, evaluate them using the positional
            // or keyword arguments passed to format()
            function replace_nested(name, key) {
                if (/\d+/.exec(key)) {
                    // If key is numeric, search in positional
                    // arguments
                    return _b_.tuple.mp_subscript(args,
                        parseInt(key))
                } else {
                    // Else try in keyword arguments
                    return _b_.dict.mp_subscript(kw, key)
                }
            }
            fmt.spec = fmt.spec.replace(/\{(.*?)\}/g,
                replace_nested)
        }
        var value
        if (fmt.name.charAt(0).search(/\d/) > -1) {
            // Numerical reference : use positional arguments
            let pos = parseInt(fmt.name)
            value = $B.$getitem(args, pos)
        } else {
            // Use keyword arguments
            value = $B.$call(getitem, fmt.name)
        }
        // If name has extensions (attributes or subscriptions)
        for (var j = 0; j < fmt.name_ext.length; j++) {
            var ext = fmt.name_ext[j]
            if (ext.charAt(0) == ".") {
                // Attribute
                value = $B.$getattr(value, ext.substr(1))
            } else {
                // Subscription
                var key = ext.substr(1, ext.length - 2)
                // An index made of digits is transformed into an integer
                if (key.charAt(0).search(/\d/) > -1) {
                    key = parseInt(key)
                }
                value = $B.$call($B.$getattr(value, "__getitem__"), key)
            }
        }

        // If the conversion flag is set, first call a function to convert
        // the value
        if (fmt.conv == "a") {
            value = _b_.ascii(value)
        } else if (fmt.conv == "r") {
            value = _b_.repr(value)
        } else if (fmt.conv == "s") {
            value = _b_.str.$factory(value)
        }

        // Call attribute __format__ to perform the actual formatting
        if ($B.is_type(value)) {
            var format_func = $B.$getattr($B.get_class(value), '__format__')
            res += $B.$call(format_func, value, fmt.spec)
        } else {
            res += $B.$call($B.$getattr(value, "__format__"), fmt.spec)
            console.log(value, $B.get_class(value), 'res', res)
        }
    }
    return $B.String(res)
}

// for str.__format__
$B.format_str = function(self, format_spec) {
    if (format_spec.length == 0) {
        return _b_.str.$factory(self)
    }

    var fmt = $B.parse_format_spec(format_spec, self)

    if (fmt.sign !== undefined) {
        $B.RAISE(_b_.ValueError,
            "Sign not allowed in string format specifier")
    }

    if (fmt.type && fmt.type != "s") {
        $B.RAISE(_b_.ValueError, "Unknown format code '" + fmt.type +
            "' for object of type 'str'")
    }

    if (fmt.precision) {
        self = self.substr(0, fmt.precision)
    }

    // For strings, alignment default to left, a 0 before the width included
    if (fmt.fill == '0' && fmt.align == '=' && ! /^.?[<>=^]/.test(format_spec)) {
        fmt.align = "<"
    }
    fmt.align = fmt.align || "<"

    return $B.String(format_width(self, fmt).string)
}

// int
$B.format_int = function(self, format_spec) {
    console.log('format int', self, format_spec)
    if (format_spec.length == 0) {
        return _b_.str.$factory(self)
    }

    let fmt = $B.parse_format_spec(format_spec, self)
    console.log('fmt', fmt)
    if (fmt.type && 'eEfFgG%'.indexOf(fmt.type) != -1) {
        // Call __format__ on float(self). nb_float, not fast_float: an int of
        // 2**53 or more is held as a BigInt, and fast_float wraps it without
        // converting, so the arithmetic inside float.__format__ raised
        // "Cannot convert a BigInt value to a number" for format(2 ** 53, '.2f').
        // nb_float is the int-to-float conversion, and it raises CPython's own
        // OverflowError for an int too large to be a float.
        return _b_.float.tp_funcs.__format__(_b_.int.nb_float(self), format_spec)
    }
    fmt.align = fmt.align || ">"

    if (fmt.type && 'bcdoxXn'.indexOf(fmt.type) == -1) {
        $B.RAISE(_b_.ValueError, "Unknown format code '" + fmt.type +
            "' for object of type 'int'")
    }

    var res, value = $B.int_value(self)
    switch (fmt.type) {
        case undefined:
        case "d":
            res = value.toString()
            break
        case "b":
            res = (value < 0 ? "-" : "") + (fmt.alternate ? "0b" : "") +
                (value < 0 ? -value : value).toString(2)
            break
        case "c":
            res = _b_.chr(value)
            break
        case "o":
            res = (value < 0 ? "-" : "") + (fmt.alternate ? "0o" : "") +
                (value < 0 ? -value : value).toString(8)
            break
        case "x":
            res = (value < 0 ? "-" : "") + (fmt.alternate ? "0x" : "") +
                (value < 0 ? -value : value).toString(16)
            break
        case "X":
            res = (value < 0 ? "-" : "") + (fmt.alternate ? "0X" : "") +
                (value < 0 ? -value : value).toString(16).toUpperCase()
            break
        case "n":
            return self // fix me
    }

    if (fmt.sign !== undefined) {
        if ((fmt.sign == " " || fmt.sign == "+" ) && value >= 0) {
            res = fmt.sign + res
        }
    }
    console.log('res', res)
    if (fmt.grouping) {
        // digits are grouped by 4 in bases 2, 8 and 16, after the sign and
        // the prefix
        var size = 'boxX'.includes(fmt.type) ? 4 : 3,
            lead = res.match(/^[-+ ]?(0[bBoOxX])?/)[0],
            rest = res.substr(lead.length),
            len = rest.length,
            nb = Math.ceil(rest.length / size),
            chunks = []
        for (var i = 0; i < nb; i++) {
            chunks.push(rest.substring(len - size * i - size, len - size * i))
        }
        chunks.reverse()
        res = lead + chunks.join(fmt.grouping)
    }
    console.log('res;;;', res, format_width(res, fmt))
    return format_width(res, fmt).string
}


// Float formatting
$B.format_float = function(self, format_spec) {
    let fmt
    if ($B.is_str(format_spec)) {
        fmt = $B.parse_format_spec(format_spec, self)
    } else {
        // when called from function part() in $B.format_complex
        fmt = format_spec
    }

    if (fmt.type && 'eEfFgGn%'.indexOf(fmt.type) == -1) {
        $B.RAISE(_b_.ValueError, "Unknown format code '" + fmt.type +
            "' for object of type 'float'")
    }

    fmt.align = fmt.align || ">"

    if (fmt.precision === undefined && fmt.type !== undefined) {
        fmt.precision = 6
    }

    let value = self.value

    if (fmt.type == "%") {
        value *= 100
    }

    var special
    if (isNaN(value)) {
        special = "nan"
    } else if (value == Number.POSITIVE_INFINITY) {
        special = "inf"
    } else if (value == Number.NEGATIVE_INFINITY) {
        special = "-inf"
    }

    let pf
    if (special) {
        // in capitals for the capital types only, and followed by % for %
        pf = format_sign(value, fmt) +
            ("EFG".includes(fmt.type ?? "-") ? special.toUpperCase() : special) +
            (fmt.type == "%" ? "%" : "")
    } else {
        pf = preformat($B.fast_float(value), fmt)
    }

    if (Object.is(self.value, -0) && ! pf.startsWith('-')) {
        // Javascript toFixed and toExponential drop the sign of -0
        pf = '-' + pf
    }

    if (fmt.z && Object.is(parseFloat(pf), -0)) {
        // if 'z' option is set, remove minus sign for negative zero
        pf = pf.substr(1)
    }

    let sign = ''
    if ('+-'.includes(pf[0])) {
        sign = pf[0]
        pf = pf.substr(1)
    }

    let raw = pf.split('.'),
        _int = raw[0],
        fract = raw[1],
        nb_seps = 0,
        exp_pos,
        fract_end,
        fract_width

    let int_digits = _int

    if (fract && fmt.decimal_grouping) {
        // position of exponential mark 'e' or 'E'
        exp_pos = Math.max(fract.indexOf('e'), fract.indexOf('E'))
        if (exp_pos > -1) {
            // position of last char in fractional before e or E
            fract_end = exp_pos - 1
        } else {
            fract_end = fract.length - 1
        }
        // number of thousands separators in fractional part
        nb_seps += Math.floor(fract_end / 3)
        // length of fractional part including separators
        fract_width = fract.length + nb_seps
    }

    if (fmt.width && fmt.fill == '0' && fmt.align == '=' && fmt.grouping) {
        // the zeros for padding are taken into acount in grouping
        let N = fmt.width - fract_width - sign.length - 1 // target width
        while (Math.floor((_int.length - 1) / 3) + _int.length < N) {
            _int = '0' + _int
        }
        raw[0] = _int
        int_digits = _int
        pf = raw.join('.')
    }

    // add number of thousands separators in integer part
    if (fmt.grouping) {
        nb_seps += Math.floor((int_digits.length - 1) / 3)
    }

    let padded
    if (fmt.width) {
        let save_width = fmt.width
        // exclude separators and sign from width count
        fmt.width -= nb_seps + sign.length
        let padded = format_width(pf, fmt)
        pf = padded.string
        fmt.width = save_width
    }

    raw = pf.split('.')
    _int = raw[0]
    fract = raw[1]

    if (fmt.grouping) {
        // ignore leading padding chars for thousands separators
        let padding_left = padded
            ? padded.fill_left
            : _int.length - int_digits.length
        let len = int_digits.length,
            nb = Math.ceil(int_digits.length / 3),
            chunks = []
        for (var i = 0; i < nb; i++) {
            chunks.push(int_digits.substring(len - 3 * i - 3, len - 3 * i))
        }
        chunks.reverse()
        _int = _int.substr(0, padding_left) + chunks.join(fmt.grouping)
    }
    if (fract && fmt.decimal_grouping) {
        // add thousands separators to fractional part
        let chunks = []
        let grouped = fract.substr(0, fract_end + 1)
        for (let i = 0, len = fract_end; i <= len; i += 3) {
            chunks.push(grouped.substring(i, i + 3))
        }
        fract = chunks.join(fmt.decimal_grouping) + fract.substr(fract_end + 1)
    }
    _int = sign + _int
    if (fract !== undefined) {
        return [_int, fract].join(".")
    }
    return _int
}

// complex
$B.format_complex = function(self, format_spec) {
    if (format_spec.length == 0) {
        return _b_.str.$factory(self)
    }
    var fmt = new $B.parse_format_spec(format_spec, self),
        type = fmt.type

    if (type !== undefined && ! 'eEfFgGn'.includes(type)) {
        $B.RAISE(_b_.ValueError,
            `Unknown format code '${type}' for object of type 'complex'`)
    }
    if (fmt.precision > max_precision) {
        $B.RAISE(_b_.ValueError, 'precision too big')
    }
    if (fmt.fill == '0') {
        $B.RAISE(_b_.ValueError,
            "Zero padding is not allowed in complex format specifier")
    }
    if (fmt.align == '=') {
        $B.RAISE(_b_.ValueError,
             "'=' alignment flag is not allowed in complex format specifier")
    }
    // With no type, as repr writes it: no real part when it is +0, the whole
    // in parentheses otherwise
    var re = self.real.value,
        skip_re = type === undefined && re == 0 && Object.is(re, 0),
        add_parens = type === undefined && ! skip_re

    // Each part formatted as a float alone, its sign shown as asked, the
    // imaginary part's always; the width is the whole's
    function part(value, sign) {
        let part_fmt = {
            type: type == 'n' || (type === undefined &&
                fmt.precision !== undefined) ? 'g' : type,
            precision: fmt.precision,
            alternate: fmt.alternate,
            grouping: fmt.grouping,
            decimal_grouping: fmt.decimal_grouping,
            z: fmt.z
        }
        var res = $B.format_float(value, part_fmt)
        if (type === undefined && fmt.precision === undefined &&
                res.endsWith('.0')) {
            res = res.substr(0, res.length - 2)
        }
        return (sign == '+' || sign == ' ') && ! res.startsWith('-') ? sign + res : res
    }

    var res = (skip_re ? '' : part(self.real, fmt.sign)) +
        part(self.imag, skip_re ? fmt.sign : '+') + 'j'

    if (add_parens) {
        res = '(' + res + ')'
    }

    fmt.align = fmt.align || '>'
    return format_width(res, fmt).string
}

})(__BRYTHON__)