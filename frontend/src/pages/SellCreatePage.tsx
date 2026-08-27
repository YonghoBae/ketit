import { useNavigate } from 'react-router'
import { useStore } from '../data/store'
import SellForm from '../features/sell/SellForm'

/** 원본 `sell-create` (4653). 등록은 로컬 상태에 추가만 하고 판매 내역으로 보낸다. */
export default function SellCreatePage() {
  const { tickets, addSellerListing } = useStore()
  const navigate = useNavigate()

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-5">
      {/* 모바일 백바가 같은 제목을 이미 보여준다 (AppShell chromeByRoute). */}
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">판매 등록</h1>
      <SellForm
        tickets={tickets}
        onSubmit={(draft) => {
          addSellerListing(draft)
          navigate('/my/sales')
        }}
      />
    </div>
  )
}
