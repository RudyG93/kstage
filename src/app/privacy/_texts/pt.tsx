import { CONTACT_EMAIL } from '@/lib/site'

export const title = 'Política de privacidade'
export const updated = 'janeiro de 2027'

export function Text() {
  return (
    <>
      <p>
        Esta página explica quais dados o KStage coleta e para que servem. A ideia é coletar o
        mínimo possível.
      </p>
      <h2>Os dados que coletamos</h2>
      <ul>
        <li>
          <strong>Conta</strong>: e-mail, nome de usuário e, se você quiser, uma foto de perfil.
        </li>
        <li>
          <strong>Login com Google, Discord ou X</strong>: se você escolher um deles, recebemos seu
          e-mail e o perfil básico que o serviço compartilha (nome, foto, identificador). Eles só
          servem para fazer seu login: seu nome e sua foto nunca aparecem no KStage. Nunca recebemos
          sua senha nem acessamos mais nada dessa conta.
        </li>
        <li>
          <strong>Atividade</strong>: os grupos que você segue, seus comentários, suas notas, suas
          curtidas, as sugestões que você envia, o idioma escolhido e seu fuso horário.
        </li>
        <li>
          <strong>Sugestão enviada sem conta</strong>: sua mensagem e, por 24 horas, uma impressão
          embaralhada do seu endereço de rede. Ela só serve para limitar o spam e não permite chegar
          até você.
        </li>
      </ul>
      <h2>Para que servem</h2>
      <p>
        Só para o serviço funcionar: fazer seu login, mostrar sua atividade e seus grupos, enviar as
        notificações que você ativou e exibir seu perfil público (nome de usuário, foto,
        comentários). Seus dados não são vendidos nem compartilhados para publicidade.
      </p>
      <h2>Hospedagem e prestadores</h2>
      <ul>
        <li>
          <strong>Supabase</strong> hospeda o banco de dados e o login.
        </li>
        <li>
          <strong>Vercel</strong> hospeda o site e fornece estatísticas anônimas, sem cookies nem
          identificadores pessoais.
        </li>
        <li>
          <strong>Have I Been Pwned</strong> informa se uma nova senha já vazou em algum lugar. Ele
          só recebe os cinco primeiros caracteres de uma impressão embaralhada, nunca sua senha, seu
          e-mail ou seu nome de usuário.
        </li>
        <li>
          <strong>YouTube</strong>, <strong>Spotify</strong> e <strong>Apple Music</strong> tocam os
          MVs e os discos. O player deles só carrega quando você abre um. Nesse momento, eles veem
          seu endereço de rede e podem usar os próprios cookies.
        </li>
      </ul>
      <h2>Cookies</h2>
      <p>
        O KStage só usa os próprios cookies: sua sessão, seu fuso horário, os grupos seguidos sem
        conta, algumas opções de exibição como o idioma, e um identificador aleatório para contar as
        visitas. Nenhum é publicitário. YouTube, Spotify e Apple Music só adicionam os deles se você
        abrir o player.
      </p>
      <h2>Suas opções</h2>
      <p>
        Você pode alterar seu perfil e suas notificações quando quiser. “Excluir minha conta”, no
        fim das suas configurações, apaga na hora sua conta e tudo o que há nela. Para qualquer
        outro pedido sobre seus dados, escreva para{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
      <h2>Contato</h2>
      <p>
        Alguma dúvida sobre esta página? Escreva para{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </>
  )
}
