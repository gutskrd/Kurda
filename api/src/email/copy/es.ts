import type { EmailLanguage } from '../templates.js';

/** Hevalo's emails in Spanish as written in Spain, like the app: tú, and a greeting that ends in a colon. */
export const es: EmailLanguage = {
  emails: {
    'verify-email': {
      subject: 'Confirma tu correo',
      text: '¡Te damos la bienvenida a Hevalo! La paloma solo quiere saber si ha dado con la ventana correcta.\n\nConfirma tu dirección de correo para terminar de configurar tu cuenta: {link}\n\nEl enlace es válido durante 24 horas. Si no has creado una cuenta en Hevalo, puedes ignorar este correo.\n\nEl equipo de Hevalo',
      button: 'Confirmar mi correo',
    },
    'verify-email-code': {
      subject: 'Tu código de verificación de Hevalo',
      text: '¡Te damos la bienvenida a Hevalo! La paloma te ha traído el código.\n\nPara terminar de configurar tu cuenta, introduce este código:\n\n{code}\n\nEl código es válido durante 15 minutos.\n\nSi no has pedido este código, puedes ignorar este correo.\n\nEl equipo de Hevalo',
    },
    'password-reset': {
      subject: 'Restablece tu contraseña',
      text: 'Hola, {username}:\n\nAlguien ha pedido restablecer la contraseña de tu cuenta de Hevalo. Si has sido tú, elige una contraseña nueva con este enlace:\n\n{link}\n\nEl enlace es válido durante una hora y solo funciona una vez.\n\nSi no lo has pedido, puedes ignorar este correo: tu contraseña seguirá siendo la misma.\n\nSi te siguen llegando estos correos sin que los pidas, escríbenos y te ayudaremos a proteger tu cuenta.\n\nEl equipo de Hevalo',
      button: 'Elegir una contraseña nueva',
    },
    'password-changed': {
      subject: 'Se ha cambiado tu contraseña',
      text: 'Hola, {username}:\n\nLa contraseña de tu cuenta de Hevalo se acaba de cambiar.\n\nSi has sido tú, no tienes que hacer nada más.\n\nSi no, restablece tu contraseña ahora mismo (elige «¿Has olvidado la contraseña?» en la pantalla de inicio de sesión) y ponte en contacto con nosotros.\n\nEl equipo de Hevalo',
    },
    'username-changed': {
      subject: 'Se ha cambiado tu nombre de usuario',
      text: 'Hola, {username}:\n\nEl nombre de usuario de tu cuenta de Hevalo acaba de cambiar de {previous} a {username} ({time}).\n\nSi has sido tú, no tienes que hacer nada más. Tu nombre de usuario anterior queda reservado para ti durante {holdDays} días, para que nadie más pueda usarlo.\n\nSi no, cambia tu contraseña ahora mismo (Ajustes › Contraseña) y ponte en contacto con nosotros.\n\nEl equipo de Hevalo',
    },
    'details-corrected': {
      subject: 'Hemos corregido los datos de tu cuenta',
      text: 'Hola, {username}:\n\nEl equipo de Hevalo ha corregido tu cuenta. Ahora dice esto:\n\nNombre: {name}\nNombre de usuario: {username}\n\nTu contraseña y todo lo que has hecho siguen igual.\n\nSi algo no está bien, escríbenos.\n\nEl equipo de Hevalo',
    },
    'email-move': {
      subject: 'Termina de trasladar tu cuenta de Hevalo',
      text: 'Hola, {username}:\n\nEl equipo de Hevalo está trasladando tu cuenta a esta dirección de correo. Para terminar, elige una contraseña nueva:\n\n{link}\n\nEl enlace es válido durante tres días y solo funciona una vez. Después inicias sesión con esta dirección y la contraseña nueva. Se cerrará la sesión en todos tus dispositivos.\n\nSi no lo has pedido, puedes ignorar este correo: no cambiará nada.\n\nEl equipo de Hevalo',
      button: 'Elegir una contraseña nueva',
    },
    'email-moving': {
      subject: 'Tu cuenta de Hevalo pasa a otra dirección de correo',
      text: 'Hola, {username}:\n\nEl equipo de Hevalo está trasladando tu cuenta a la dirección {address}. El cambio se hace en cuanto se use el enlace que hemos enviado allí.\n\nSi lo has pedido tú, no tienes que hacer nada más.\n\nSi no, restablece tu contraseña ahora mismo (elige «¿Has olvidado la contraseña?» en la pantalla de inicio de sesión). Así se detiene el traslado.\n\nEl equipo de Hevalo',
    },
    'oauth-no-password': {
      subject: 'Crea una contraseña para tu cuenta',
      text: 'Hola, {username}:\n\nAlguien ha pedido restablecer la contraseña de tu cuenta de Hevalo. Tu cuenta todavía no tiene contraseña, porque inicias sesión con otro servicio.\n\nSi también quieres iniciar sesión con tu dirección de correo y una contraseña, créala aquí: {link}\n\nEl enlace es válido durante una hora. Si no lo has pedido, puedes ignorar este correo: no cambiará nada.\n\nEl equipo de Hevalo',
      button: 'Crear una contraseña',
    },
    'deletion-notice': {
      subject: 'Tu cuenta se va a eliminar',
      text: 'Hola, {username}:\n\nNos has pedido que eliminemos tu cuenta de Hevalo. Se eliminará definitivamente dentro de {graceDays} días, con todo lo que contiene.\n\nSi cambias de opinión, vuelve a iniciar sesión antes de esa fecha: la eliminación se cancelará y tu cuenta y tu progreso se quedarán como están.\n\nSi no lo has pedido tú, inicia sesión ahora y cambia tu contraseña.\n\nEl equipo de Hevalo',
    },
    'moderation-urgent': {
      subject: 'Una nueva denuncia urgente por revisar',
      text: 'Hay una nueva denuncia urgente en Hevalo que hay que revisar lo antes posible.\n\nÁbrela aquí: {link}\n\nModeración de Hevalo',
      button: 'Abrir la denuncia',
    },
    'copyright-received': {
      subject: 'Hemos recibido tu aviso de derechos de autor ({reference})',
      text: 'Gracias. Hemos recibido tu aviso de derechos de autor sobre {link}.\n\nTu referencia es {reference}. Una persona de Hevalo lo revisará y te enviará nuestra decisión por correo.\n\nSi quieres añadir algo, escribe a {contact} e indica tu referencia.\n\nHevalo',
    },
    'copyright-removed': {
      subject: 'Tu aviso de derechos de autor: hemos retirado el contenido ({reference})',
      text: 'Hemos revisado tu aviso de derechos de autor {reference} y hemos retirado el contenido que denunciaste o bloqueado el acceso a él.\n\nA quien lo publicó se le ha explicado el motivo. Si envía un contraaviso, te reenviaremos una copia.\n\nHevalo',
    },
    'copyright-upheld': {
      subject: 'Tu aviso de derechos de autor: nuestra decisión ({reference})',
      text: 'Hemos revisado tu aviso de derechos de autor {reference}, te hemos dado la razón y hemos tomado medidas contra la cuenta implicada.\n\nTu aviso no señalaba ninguna publicación concreta que pudiéramos retirar, así que no se ha retirado nada a raíz de él. Si el material sigue en Hevalo, escribe a {contact} con el enlace exacto e indica tu referencia.\n\nHevalo',
    },
    'copyright-kept': {
      subject: 'Tu aviso de derechos de autor: nuestra decisión ({reference})',
      text: 'Hemos revisado tu aviso de derechos de autor {reference} y no hemos retirado el contenido. Con lo que indica el aviso, no hemos podido confirmar que infrinja tus derechos.\n\nSi puedes contarnos más, escribe a {contact} e indica tu referencia.\n\nHevalo',
    },
    'copyright-counter-notice': {
      subject: 'Un contraaviso a tu aviso de derechos de autor ({reference})',
      text: 'La persona que publicó el contenido que denunciaste en {reference} ha enviado un contraaviso. Afirma que se retiró por error o por una identificación equivocada. Su contraaviso, tal como lo envió:\n\nNombre: {name}\nDirección: {address}\nTeléfono: {phone}\nCorreo: {email}\n\nDeclaración:\n{statement}\n\nDeclara bajo pena de perjurio que cree de buena fe que el contenido se retiró por error o por una identificación equivocada, acepta la jurisdicción de los tribunales indicados en 17 U.S.C. §512(g)(3)(D) y aceptará las notificaciones judiciales que le hagas llegar. Firma: {signature}\n\nSi antes del {restoreDate} no nos comunicas en {contact} que has presentado una demanda para detener la infracción, es posible que volvamos a publicar el contenido.\n\nHevalo',
    },
    'new-sign-in': {
      subject: 'Nuevo inicio de sesión en tu cuenta de Hevalo',
      text: 'Hola, {username}:\n\nHemos detectado un nuevo inicio de sesión en tu cuenta de Hevalo, desde un dispositivo en el que nunca se había usado ({time}).\n\nSi has sido tú, no tienes que hacer nada.\n\nSi no, restablece tu contraseña ahora mismo (elige «¿Has olvidado la contraseña?» en la pantalla de inicio de sesión). Así se cerrará la sesión en todos tus dispositivos.\n\nEl equipo de Hevalo',
    },
    'session-ended': {
      subject: 'Hemos cerrado la sesión en uno de tus dispositivos para proteger tu cuenta',
      text: 'Hola, {username}:\n\nEl inicio de sesión de Hevalo de uno de tus dispositivos se ha usado desde otro dispositivo ({time}). Eso puede significar que alguien lo ha copiado, así que hemos cerrado la sesión en ese dispositivo para proteger tu cuenta.\n\nSi has sido tú, solo tienes que volver a iniciar sesión.\n\nSi no, restablece tu contraseña ahora mismo (elige «¿Has olvidado la contraseña?» en la pantalla de inicio de sesión). Así se cerrará la sesión en todos tus dispositivos.\n\nEl equipo de Hevalo',
    },
    'sign-in-attempts': {
      subject: 'Muchos intentos fallidos de iniciar sesión en tu cuenta de Hevalo',
      text: 'Hola, {username}:\n\nAlguien ha probado varias contraseñas incorrectas en tu cuenta de Hevalo, así que hemos pausado durante un tiempo los inicios de sesión desde dispositivos nuevos ({time}). Los dispositivos que ya usas no se ven afectados.\n\nSi has sido tú, espera un poco o restablece tu contraseña (elige «¿Has olvidado la contraseña?» en la pantalla de inicio de sesión).\n\nSi no, tu contraseña no ha cambiado, pero conviene que elijas una nueva que no uses en ningún otro sitio.\n\nEl equipo de Hevalo',
    },
    'security-alert': {
      subject: 'Alerta de seguridad de Hevalo: {headline}',
      text: 'Algo en Hevalo necesita tu atención:\n\n{list}\n\nAbre el registro de seguridad para ver qué ha pasado y márcalo como revisado: {link}\n\nSi has sido tú, no tienes que hacer nada más. Si no, cambia tu contraseña ahora mismo.\n\nSeguridad de Hevalo',
      button: 'Abrir el registro de seguridad',
    },
    'account-suspended': {
      subject: 'Tu cuenta de Hevalo está suspendida',
      text: 'Hola, {username}:\n\nTu cuenta de Hevalo está suspendida hasta el {until}. {statement}\n\nLa norma: {rule}.\n\n{content}\n\n{review}\n\n¿Crees que nos hemos equivocado? Durante los próximos seis meses puedes pedir que una persona lo revise. Inicia sesión para leer el motivo y pedir una revisión: {link}\n\nTambién puedes llevar esta decisión ante un tribunal o a un órgano certificado de resolución extrajudicial de litigios.\n\nDesde ahí también puedes pedir una copia de tus datos o la eliminación de tu cuenta.\n\nEl equipo de Hevalo',
      button: 'Iniciar sesión en Hevalo',
    },
    'account-closed': {
      subject: 'Tu cuenta de Hevalo se ha cerrado',
      text: 'Hola, {username}:\n\nTu cuenta de Hevalo se ha cerrado y ya no puedes usarla. {statement}\n\nLa norma: {rule}.\n\n{content}\n\n{review}\n\n¿Crees que nos hemos equivocado? Durante los próximos seis meses puedes pedir que una persona lo revise. Inicia sesión para leer el motivo y pedir una revisión: {link}\n\nTambién puedes llevar esta decisión ante un tribunal o a un órgano certificado de resolución extrajudicial de litigios.\n\nDesde ahí también puedes pedir una copia de tus datos o la eliminación de tu cuenta.\n\nEl equipo de Hevalo',
      button: 'Iniciar sesión en Hevalo',
    },
    'parental-ended': {
      subject: 'El control parental de {teen} ha terminado',
      text: 'Hola, {username}:\n\n{teen} ha desconectado tu cuenta de su control parental en Hevalo ({time}). Ya no puedes ver su tiempo de aprendizaje ni su progreso, ni cambiar sus ajustes.\n\nSi queréis volver a estar conectados, hablad primero entre vosotros. Puedes crear un código nuevo en Ajustes › Control parental, y {teen} podrá introducirlo en su propia cuenta.\n\nEl equipo de Hevalo',
    },
    'parental-parent-added': {
      subject: 'Otra cuenta de padre o madre está conectada a {teen}',
      text: 'Hola, {username}:\n\n{parent} se ha conectado en Hevalo como padre o madre de {teen} ({time}). Desde ahora puede ver el tiempo de aprendizaje y el progreso de {teen}, y hacer los ajustes más estrictos, pero no más flexibles.\n\nSi no sabes quién es, habla con {teen} y ponte en contacto con nosotros. {teen} también puede pedir que termine la supervisión de un padre o madre en Ajustes › Control parental.\n\nEl equipo de Hevalo',
    },
    'parental-leave-requested': {
      subject: '{teen} ha pedido terminar la supervisión',
      text: 'Hola, {username}:\n\n{teen} ha pedido en Hevalo dejar de estar bajo tu supervisión ({time}). La supervisión terminará el {endsOn}, a menos que dejes ir a {teen} antes. Hasta entonces, todo sigue como lo has configurado.\n\nLo mejor es que lo habléis primero. Si quieres dejar ir a {teen} ya, abre Ajustes › Control parental › {teen}.\n\nEl equipo de Hevalo',
    },
    'family-child-added': {
      subject: 'Has creado un perfil infantil para {child}',
      text: 'Hola, {username}:\n\nHas creado un perfil infantil para {child} en Hevalo ({time}). Como madre, padre o tutor, has aceptado que Hevalo guarde lo que su aprendizaje necesita: nombre o apodo, mes y año de nacimiento, avatar, su aprendizaje y su tiempo en la app, la zona horaria y el idioma de su móvil, y los móviles en los que el perfil tiene la sesión iniciada. Solo se usa para su aprendizaje y tus controles: nunca para publicidad y nunca se vende. Fuera de tu familia, los demás solo ven dos cosas: sus jugadas en los juegos, donde aparece como «Jugador» y un número, y, en un certificado que obtenga, su nombre de pila y la inicial de su apellido. Solo lo tratan los servicios que alojan Hevalo, envían sus correos y entregan sus notificaciones.\n\nPuedes ver su aprendizaje, descargar sus datos y eliminar el perfil cuando quieras en Ajustes › Familia. Cómo cuida Hevalo los datos de los niños: {privacy}\n\nSi no has creado este perfil o quieres eliminarlo ya, abre este enlace: {link}\n\nTe muestra de qué perfil se trata y solo lo elimina cuando lo confirmas allí. El enlace es válido durante 7 días. Después, elimina el perfil desde la app.\n\nEl equipo de Hevalo',
      button: 'Ver el perfil y eliminarlo',
    },
    'family-child-unused': {
      subject: 'El perfil de {child} se eliminará pronto',
      text: 'Hola, {username}:\n\nNadie ha usado el perfil infantil de {child} en Hevalo en once meses. Un perfil infantil sin usar se elimina al cabo de un año, con todo lo que contiene, así que este se eliminará dentro de un mes aproximadamente.\n\nPara conservarlo, abre este enlace: {link}\n\nEl enlace es válido durante 45 días. Si prefieres que se elimine ya, elimínalo en Ajustes › Familia.\n\nEl equipo de Hevalo',
      button: 'Conservar el perfil',
    },
    'plus-trial-ends': {
      subject: 'Tu semana gratis de Hevalo+ termina el {date}',
      text: 'Hola, {username}:\n\nTu semana gratis de Hevalo+ termina el {date}. Si continúas, tu plan empieza ese día, con su primer pago.\n\nSi prefieres dejarlo, cancela antes en la tienda de aplicaciones de tu móvil: {link}\n\nEn cualquier caso, todas las lecciones siguen siendo gratis.\n\nEl equipo de Hevalo',
      button: 'Gestionar tu suscripción',
    },
    'plus-renews': {
      subject: 'Tu Hevalo+ anual se renueva el {date}',
      text: 'Hola, {username}:\n\nTu Hevalo+ anual se renueva el {date}, con el pago del próximo año. Si te quedas, no tienes que hacer nada.\n\nPara cambiar o cancelar tu plan, abre antes la tienda de aplicaciones de tu móvil: {link}\n\nGracias por ayudar a que Hevalo siga adelante.\n\nEl equipo de Hevalo',
      button: 'Gestionar tu suscripción',
    },
    'plus-renews-half': {
      subject: 'Tu Hevalo+ semestral se renueva el {date}',
      text: 'Hola, {username}:\n\nTu Hevalo+ semestral se renueva el {date}, con el pago de los próximos seis meses. Si te quedas, no tienes que hacer nada.\n\nPara cambiar o cancelar tu plan, abre antes la tienda de aplicaciones de tu móvil: {link}\n\nGracias por ayudar a que Hevalo siga adelante.\n\nEl equipo de Hevalo',
      button: 'Gestionar tu suscripción',
    },
    'plus-anniversary': {
      subject: 'Tu Hevalo+ mensual se renueva de nuevo el {date}',
      text: 'Hola, {username}:\n\nUn aviso una vez al año, para que ningún cobro te sorprenda: tu Hevalo+ se renueva cada mes, la próxima vez el {date}, con el pago de ese mes. Si te quedas, no tienes que hacer nada.\n\nPara cambiar o cancelar tu plan, abre la tienda de aplicaciones de tu móvil: {link}\n\nGracias por ayudar a que Hevalo siga adelante.\n\nEl equipo de Hevalo',
      button: 'Gestionar tu suscripción',
    },
  },
  help: '¿Necesitas ayuda? Escribe a {email}.',
  fallback: 'Si el botón no funciona, copia este enlace:',
};
