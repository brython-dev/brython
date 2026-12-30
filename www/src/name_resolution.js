"use strict";
(function($B) {

/*
Code for runtime name resolution
*/

let _b_ = $B.builtins


function resolve_in_namespace(name, ns) {
    if (ns.$proxy) {
        // namespace is a proxy around the locals argument of exec()
        return ns[name] === undefined
            ? $B.NULL
            : ns[name]
    }
    if ($B.exact_type(ns, $B.module)) {
        return $B.module.tp_getattro(ns, name)
    }
    if (Object.hasOwn(ns, name)) {
        return ns[name]
    }
    return $B.NULL
}

// Resolve a name in a list of namespaces
$B.RENV = function(name, namespaces, inum) {
    var test = false // name == 'a'
    if (test) {
        console.log('resolve in scopes', name, 'namespaces', namespaces)
    }
    for (var ns of namespaces.concat(_b_)) {
        let v = resolve_in_namespace(name, ns)
        if (v !== $B.NULL) {
            if (test) {
                console.log('in namespace', ns, v.value)
            }
            return v
        }
    }
    var exc = $B.name_error(name)
    $B.set_inum(inum)
    throw exc
}

$B.RLOC = function(name, locals, inum) {
    // version used to resolve a Name object at local level.
    if (locals.hasOwnProperty(name)) {
        return locals[name]
    }
    let exc = $B.EXC(_b_.UnboundLocalError,
        `cannot access local variable '${name}' ` +
        `where it is not associated with a value`
    )
    $B.set_inum(exc, inum)
    throw exc
}

$B.RLOC_CLS = function(name, frame, inum) {
    // Version used to resolve a local name in a class body. If it is
    // not yet bound, search in locals, globals and builtins
    // (Language Reference 4.2.2)
    return $B.RENV(name, [frame[1], frame[3]], inum)
}

$B.RGLOB = function(name, globals, inum) {
    // Resolve in globals or builtins
    let v = resolve_in_namespace(name, globals)
    if (v !== $B.NULL) {
        return v
    }
    if (Object.hasOwn(_b_, name)) {
        return _b_[name]
    }
    $B.set_inum(inum)
    throw $B.name_error(name)
}

})(__BRYTHON__)