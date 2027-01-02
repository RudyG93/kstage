import { CONTACT_EMAIL } from '@/lib/site'

export const title = '개인정보 처리방침'
export const updated = '2027년 1월'

export function Text() {
  return (
    <>
      <p>
        KStage가 어떤 데이터를 모으고 어디에 쓰는지 설명합니다. 서비스 운영에 꼭 필요한 최소한의
        데이터만 모읍니다.
      </p>
      <h2>모으는 데이터</h2>
      <ul>
        <li>
          <strong>계정</strong>: 이메일 주소, 사용자 이름, 그리고 원하는 경우 프로필 사진.
        </li>
        <li>
          <strong>Google, Discord, X 로그인</strong>: 이 중 하나를 선택하면 이메일 주소와 해당
          서비스가 공유하는 기본 프로필(이름, 사진, 계정 ID)을 받습니다. 로그인에만 쓰며, 이름과
          사진은 KStage에 표시되지 않습니다. 비밀번호를 받지 않고, 그 계정의 다른 정보도 보지
          않습니다.
        </li>
        <li>
          <strong>이용 기록</strong>: 팔로우한 그룹, 댓글, 평가, 좋아요, 보낸 의견, 선택한 언어,
          시간대.
        </li>
        <li>
          <strong>계정 없이 보낸 의견</strong>: 내용과, 24시간 동안만 보관하는 네트워크 주소의
          변환값. 스팸을 막는 데만 쓰며, 이 값으로 본인을 알아낼 수 없습니다.
        </li>
      </ul>
      <h2>사용 목적</h2>
      <p>
        서비스 제공에만 씁니다. 로그인, 팔로우와 이용 기록 표시, 직접 켠 알림 발송, 공개
        프로필(사용자 이름, 사진, 댓글) 표시가 전부입니다. 데이터를 팔거나 광고 목적으로 공유하지
        않습니다.
      </p>
      <h2>이용하는 서비스</h2>
      <ul>
        <li>
          <strong>Supabase</strong>: 데이터베이스와 로그인.
        </li>
        <li>
          <strong>Vercel</strong>: 사이트 운영과 익명 통계(쿠키나 개인 식별 정보를 쓰지 않습니다).
        </li>
        <li>
          <strong>Have I Been Pwned</strong>: 새 비밀번호가 유출된 적이 있는지 확인합니다. 변환값의
          처음 다섯 글자만 보내며, 비밀번호, 이메일, 사용자 이름은 보내지 않습니다.
        </li>
        <li>
          <strong>YouTube</strong>, <strong>Spotify</strong>, <strong>Apple Music</strong>: 뮤비와
          앨범을 재생합니다. 직접 열었을 때만 플레이어를 불러오며, 이때 네트워크 주소가 전달되고 각
          서비스의 쿠키가 저장될 수 있습니다.
        </li>
      </ul>
      <h2>쿠키</h2>
      <p>
        KStage는 자체 쿠키만 사용합니다. 로그인 상태, 시간대, 계정 없이 팔로우한 그룹, 언어 같은
        화면 설정, 방문 수를 세기 위한 임의의 ID입니다. 광고용 쿠키는 없습니다. YouTube, Spotify,
        Apple Music의 쿠키는 플레이어를 열었을 때만 추가됩니다.
      </p>
      <h2>할 수 있는 일</h2>
      <p>
        프로필과 알림 설정은 언제든 바꿀 수 있습니다. 설정 맨 아래의 ‘계정 삭제’를 누르면 계정과 그
        안의 내용이 바로 지워집니다. 데이터에 관한 다른 요청은{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> 주소로 알려 주세요.
      </p>
      <h2>문의</h2>
      <p>
        이 페이지에 대해 궁금한 점은 <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> 주소로
        보내 주세요.
      </p>
    </>
  )
}
