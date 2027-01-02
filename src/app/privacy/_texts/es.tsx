import { CONTACT_EMAIL } from '@/lib/site'

export const title = 'Política de privacidad'
export const updated = 'enero de 2027'

export function Text() {
  return (
    <>
      <p>
        Esta página explica qué datos recopila KStage y para qué sirven. La idea es recopilar los
        menos posibles.
      </p>
      <h2>Los datos que recopilamos</h2>
      <ul>
        <li>
          <strong>Cuenta</strong>: correo electrónico, nombre de usuario y, si quieres, una foto de
          perfil.
        </li>
        <li>
          <strong>Inicio de sesión con Google, Discord o X</strong>: si eliges uno de ellos,
          recibimos tu correo y el perfil básico que comparte ese servicio (nombre, foto,
          identificador). Solo sirve para iniciar tu sesión: tu nombre y tu foto nunca aparecen en
          KStage. Nunca recibimos tu contraseña ni accedemos a nada más de esa cuenta.
        </li>
        <li>
          <strong>Actividad</strong>: los grupos que sigues, tus comentarios, tus notas, tus «me
          gusta», las sugerencias que envías, el idioma elegido y tu zona horaria.
        </li>
        <li>
          <strong>Sugerencia enviada sin cuenta</strong>: tu mensaje y, durante 24 horas, una huella
          cifrada de tu dirección de red. Solo sirve para limitar el spam y no permite llegar hasta
          ti.
        </li>
      </ul>
      <h2>Para qué sirven</h2>
      <p>
        Solo para que el servicio funcione: iniciar tu sesión, mostrar tu actividad y tus grupos,
        enviar las notificaciones que activaste y mostrar tu perfil público (nombre de usuario,
        foto, comentarios). Tus datos no se venden ni se comparten con fines publicitarios.
      </p>
      <h2>Alojamiento y proveedores</h2>
      <ul>
        <li>
          <strong>Supabase</strong> aloja la base de datos y el inicio de sesión.
        </li>
        <li>
          <strong>Vercel</strong> aloja el sitio y ofrece estadísticas anónimas, sin cookies ni
          identificadores personales.
        </li>
        <li>
          <strong>Have I Been Pwned</strong> indica si una nueva contraseña ya se filtró en algún
          sitio. Solo recibe los cinco primeros caracteres de una huella cifrada, nunca tu
          contraseña, tu correo ni tu nombre de usuario.
        </li>
        <li>
          <strong>YouTube</strong>, <strong>Spotify</strong> y <strong>Apple Music</strong>{' '}
          reproducen los MVs y los discos. Su reproductor solo se carga si abres uno. Entonces ven
          tu dirección de red y pueden usar sus propias cookies.
        </li>
      </ul>
      <h2>Cookies</h2>
      <p>
        KStage solo usa sus propias cookies: tu sesión, tu zona horaria, los grupos que sigues sin
        cuenta, algunas opciones de pantalla como el idioma, y un identificador aleatorio para
        contar las visitas. Ninguna es publicitaria. YouTube, Spotify y Apple Music solo añaden las
        suyas si abres su reproductor.
      </p>
      <h2>Tus opciones</h2>
      <p>
        Puedes cambiar tu perfil y tus notificaciones cuando quieras. «Eliminar mi cuenta», al final
        de tus ajustes, borra al momento tu cuenta y todo lo que contiene. Para cualquier otra
        petición sobre tus datos, escribe a <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
      <h2>Contacto</h2>
      <p>
        ¿Una pregunta sobre esta página? Escribe a{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </>
  )
}
